/**
 * Competition engine.
 *
 * The live state of every running competition is held in memory (a "runtime") so that
 * answering is instant even with hundreds of players. Everything important is also written
 * to MongoDB (answers in batches, scores at question close, results at the end), and
 * recoverRunning() can rebuild runtimes after a server restart.
 *
 * Lifecycle: waiting -> starting -> [open -> closed]* -> completed
 */
const env = require('../config/env');
const { getIO } = require('../config/socket');
const Competition = require('../models/Competition');
const Participant = require('../models/Participant');
const Question = require('../models/Question');
const Section = require('../models/Section');
const Answer = require('../models/Answer');
const Result = require('../models/Result');
const scoring = require('./scoring.service');
const { recordAnswer, flushAnswers } = require('./answer.service');
const { HttpError } = require('../middleware/error');

const runtimes = new Map();
const loading = new Map();
const TOP_N = 10;
const room = (id) => `c:${id}`;
const hostRoom = (id) => `h:${id}`;
const userRoom = (id) => `u:${id}`;
const log = (msg, err) => console.error(`[competition] ${msg}`, err ? err.message : '');

/* ------------------------------------------------------------------ runtime */

function createRuntime(comp, participants) {
  const rt = {
    id: String(comp._id),
    quizId: String(comp.quizId),
    hostId: String(comp.hostId),
    title: comp.quizTitle,
    joinCode: comp.joinCode,
    status: comp.status,
    phase: comp.phase || 'idle',
    index: comp.currentQuestionIndex ?? -1,
    total: comp.totalQuestions || 0,
    questions: [],
    startedAt: comp.questionStartedAt ? +comp.questionStartedAt : 0,
    endsAt: comp.questionEndsAt ? +comp.questionEndsAt : 0,
    nextAt: comp.nextQuestionAt ? +comp.nextQuestionAt : 0,
    answers: new Map(),
    orderCounter: 0,
    pending: [],
    participants: new Map(),
    conn: new Map(),
    lastClosed: null,
    lastResults: new Map(),
    leaderboard: [],
    timer: null,
    flushTimer: null,
    lobbyTimer: null,
    persist: Promise.resolve(),
  };
  for (const p of participants) {
    rt.participants.set(String(p.studentId), {
      id: String(p.studentId),
      name: p.name,
      score: p.totalScore || 0,
      correct: p.correctAnswers || 0,
      answered: p.answeredCount || 0,
      totalMs: p.totalResponseTimeMs || 0,
      rank: p.currentRank || 0,
    });
  }
  rt.leaderboard = scoring.rankParticipants([...rt.participants.values()]);
  return rt;
}

async function getRuntime(id) {
  if (runtimes.has(id)) return runtimes.get(id);
  if (loading.has(id)) return loading.get(id);
  const p = (async () => {
    const comp = await Competition.findById(id).lean();
    if (!comp) return null;
    const parts = await Participant.find({ competitionId: id }).lean();
    const rt = createRuntime(comp, parts);
    if (comp.status === 'running') await loadQuestions(rt, comp.questionIds);
    runtimes.set(id, rt);
    return rt;
  })().finally(() => loading.delete(id));
  loading.set(id, p);
  return p;
}

async function requireRuntime(id) {
  const rt = await getRuntime(id);
  if (!rt) throw new HttpError(404, 'Competition not found');
  return rt;
}

async function loadQuestions(rt, ids) {
  const docs = await Question.find({ _id: { $in: ids } }).lean();
  const sections = await Section.find({ quizId: rt.quizId }).lean();
  const sectionTitle = new Map(sections.map((s) => [String(s._id), s.title]));
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  rt.questions = ids
    .map((id) => byId.get(String(id)))
    .filter(Boolean)
    .map((d) => ({
      id: String(d._id),
      text: d.questionText,
      options: d.options,
      correct: d.correctOption, // never leaves the server while the question is open
      sectionTitle: sectionTitle.get(String(d.sectionId)) || '',
    }));
  rt.total = rt.questions.length;
}

/* ------------------------------------------------------------------ views sent to clients */

const top = (rt, n = TOP_N) =>
  rt.leaderboard.slice(0, n).map((p) => ({ userId: p.id, name: p.name, score: p.score, correct: p.correct, rank: p.rank }));

// Answer key is deliberately NOT part of this payload (SRS 17.2)
function publicQuestion(rt) {
  const q = rt.questions[rt.index];
  return {
    index: rt.index,
    total: rt.total,
    sectionTitle: q.sectionTitle,
    text: q.text,
    options: q.options,
    durationMs: env.QUESTION_DURATION_MS,
    startedAt: rt.startedAt,
    endsAt: rt.endsAt,
    serverNow: Date.now(),
  };
}

function buildState(rt, userId, role) {
  const state = {
    competitionId: rt.id,
    title: rt.title,
    joinCode: rt.joinCode,
    status: rt.status,
    phase: rt.phase,
    index: rt.index,
    total: rt.total,
    serverNow: Date.now(),
    participantCount: rt.participants.size,
    onlineCount: rt.conn.size,
    leaderboard: top(rt),
    question: rt.status === 'running' && rt.phase === 'open' ? publicQuestion(rt) : null,
    closed: rt.status === 'running' && rt.phase === 'closed' ? rt.lastClosed : null,
    startsAt: rt.phase === 'starting' ? rt.nextAt : null,
  };
  if (role === 'student') {
    const p = rt.participants.get(userId);
    state.me = p ? { score: p.score, rank: p.rank, correct: p.correct } : null;
    const mine = rt.answers.get(userId);
    state.answered = rt.phase === 'open' && !!mine;
    state.selected = rt.phase === 'open' && mine ? mine.option : null; // own choice only
    state.lastResult = rt.phase === 'closed' ? rt.lastResults.get(userId) || null : null;
  } else {
    state.answeredCount = rt.phase === 'open' ? rt.answers.size : 0;
    state.participants = participantList(rt);
  }
  return state;
}

const participantList = (rt) =>
  [...rt.participants.values()].slice(-600).map((p) => ({ id: p.id, name: p.name, online: rt.conn.has(p.id) }));

/* ------------------------------------------------------------------ lobby */

function markLobbyDirty(rt) {
  if (rt.lobbyTimer) return;
  rt.lobbyTimer = setTimeout(() => {
    rt.lobbyTimer = null;
    const io = getIO();
    if (!io) return;
    const all = [...rt.participants.values()];
    io.to(room(rt.id)).emit('lobby:update', {
      count: all.length,
      online: rt.conn.size,
      recent: all.slice(-24).map((p) => p.name),
    });
    io.to(hostRoom(rt.id)).emit('host:lobby', { count: all.length, online: rt.conn.size, participants: participantList(rt) });
  }, 400);
}

// Live "answered X of Y" counter for the host, throttled so 500 answers = a handful of messages
function markProgress(rt) {
  if (rt.progressTimer) return;
  rt.progressTimer = setTimeout(() => {
    rt.progressTimer = null;
    getIO().to(hostRoom(rt.id)).emit('host:progress', { answeredCount: rt.answers.size, participantCount: rt.participants.size });
  }, 300);
}

async function registerParticipant(code, user) {
  const comp = await Competition.findOne({ joinCode: code }).select('_id status').lean();
  if (!comp) throw new HttpError(404, 'That code does not match any competition. Check it and try again');
  const rt = await requireRuntime(String(comp._id));
  if (rt.participants.has(user.id)) return rt; // rejoining is always fine
  if (rt.status !== 'waiting') {
    throw new HttpError(409, rt.status === 'running' ? 'This competition has already started' : 'This competition has ended');
  }
  await Participant.updateOne(
    { competitionId: rt.id, studentId: user.id },
    { $setOnInsert: { name: user.name, joinedAt: new Date() } },
    { upsert: true }
  );
  rt.participants.set(user.id, { id: user.id, name: user.name, score: 0, correct: 0, answered: 0, totalMs: 0, rank: 0 });
  markLobbyDirty(rt);
  return rt;
}

function attachConnection(rt, userId) {
  rt.conn.set(userId, (rt.conn.get(userId) || 0) + 1);
  if (rt.participants.has(userId)) {
    Participant.updateOne({ competitionId: rt.id, studentId: userId }, { connectionStatus: 'connected' }).catch(() => {});
  }
  markLobbyDirty(rt);
}

function detachConnection(rt, userId) {
  const n = (rt.conn.get(userId) || 1) - 1;
  if (n <= 0) {
    rt.conn.delete(userId);
    if (rt.participants.has(userId)) {
      Participant.updateOne({ competitionId: rt.id, studentId: userId }, { connectionStatus: 'disconnected' }).catch(() => {});
    }
  } else rt.conn.set(userId, n);
  markLobbyDirty(rt);
}

/* ------------------------------------------------------------------ lifecycle */

async function start(rt, hostId) {
  if (rt.hostId !== hostId) throw new HttpError(403, 'Only the host can start this competition');
  if (rt.status !== 'waiting') throw new HttpError(409, 'This competition has already started');
  if (rt.participants.size === 0) throw new HttpError(409, 'Wait for at least one student to join');

  // Snapshot the quiz so later edits cannot change a live competition
  const sections = await Section.find({ quizId: rt.quizId }).sort({ order: 1, _id: 1 }).lean();
  const questions = await Question.find({ quizId: rt.quizId }).lean();
  const ids = [];
  for (const s of sections) {
    questions
      .filter((q) => String(q.sectionId) === String(s._id))
      .sort((a, b) => a.order - b.order || String(a._id).localeCompare(String(b._id)))
      .forEach((q) => ids.push(q._id));
  }
  if (!ids.length) throw new HttpError(409, 'This quiz has no questions');
  await loadQuestions(rt, ids);
  if (rt.status !== 'waiting') throw new HttpError(409, 'This competition has already started');

  const now = Date.now();
  rt.status = 'running';
  rt.phase = 'starting';
  rt.index = -1;
  rt.nextAt = now + env.START_COUNTDOWN_MS;
  await Competition.updateOne(
    { _id: rt.id },
    { status: 'running', phase: 'starting', startedAt: new Date(now), questionIds: ids, totalQuestions: ids.length, currentQuestionIndex: -1, nextQuestionAt: new Date(rt.nextAt) }
  );
  getIO().to(room(rt.id)).emit('competition:started', { total: rt.total, startsAt: rt.nextAt, serverNow: now });
  rt.timer = setTimeout(() => openNext(rt), env.START_COUNTDOWN_MS);
}

function openNext(rt) {
  clearTimeout(rt.timer);
  if (rt.status !== 'running') return;
  if (rt.index + 1 >= rt.total) return finish(rt);

  rt.index += 1;
  const now = Date.now();
  rt.phase = 'open';
  rt.startedAt = now;
  rt.endsAt = now + env.QUESTION_DURATION_MS; // server-authoritative deadline (SRS 17.1)
  rt.answers = new Map();
  rt.orderCounter = 0;
  rt.lastClosed = null;
  rt.lastResults = new Map();

  Competition.updateOne(
    { _id: rt.id },
    { phase: 'open', currentQuestionIndex: rt.index, questionStartedAt: new Date(rt.startedAt), questionEndsAt: new Date(rt.endsAt) }
  ).catch((e) => log('persist open failed', e));

  getIO().to(room(rt.id)).emit('question:open', publicQuestion(rt));
  rt.timer = setTimeout(() => closeQuestion(rt), env.QUESTION_DURATION_MS);
}

function closeQuestion(rt, { schedule = true } = {}) {
  if (rt.phase !== 'open' || rt.status !== 'running') return;
  clearTimeout(rt.timer);
  rt.phase = 'closed'; // from this instant every late submission is rejected
  const io = getIO();
  const q = rt.questions[rt.index];

  const evaluated = scoring.evaluateQuestion(
    [...rt.answers.entries()].map(([uid, a]) => ({ uid, option: a.option, order: a.order, ms: a.ms })),
    q.correct
  );

  const counts = new Array(q.options.length).fill(0);
  for (const e of evaluated) {
    counts[e.option] += 1;
    const p = rt.participants.get(e.uid);
    p.answered += 1;
    p.score += e.points;
    if (e.isCorrect) {
      p.correct += 1;
      p.totalMs += e.ms;
    }
  }
  rt.leaderboard = scoring.rankParticipants([...rt.participants.values()]);

  const byUid = new Map(evaluated.map((e) => [e.uid, e]));
  const isLast = rt.index + 1 >= rt.total;
  rt.nextAt = Date.now() + env.BREAK_MS;
  rt.lastClosed = {
    index: rt.index,
    total: rt.total,
    questionText: q.text,
    options: q.options,
    correctOption: q.correct,
    counts,
    answeredCount: evaluated.length,
    participantCount: rt.participants.size,
    leaderboard: top(rt),
    isLast,
    nextAt: schedule ? rt.nextAt : null,
    serverNow: Date.now(),
  };

  io.to(room(rt.id)).emit('question:closed', rt.lastClosed);
  for (const p of rt.participants.values()) {
    const e = byUid.get(p.id);
    const result = {
      selected: e ? e.option : null,
      isCorrect: e ? e.isCorrect : false,
      points: e ? e.points : 0,
      questionRank: e ? e.questionRank : 0,
      correctOption: q.correct,
      score: p.score,
      rank: p.rank,
    };
    rt.lastResults.set(p.id, result);
    io.to(userRoom(p.id)).emit('answer:result', result);
  }

  persistClose(rt, q, evaluated);

  if (schedule) rt.timer = setTimeout(() => openNext(rt), env.BREAK_MS);
}

function persistClose(rt, q, evaluated) {
  const idx = rt.index;
  flushAnswers(rt); // make sure raw answers are inserted first
  rt.persist = rt.persist.then(async () => {
    try {
      if (evaluated.length) {
        await Answer.bulkWrite(
          evaluated.map((e) => ({
            updateOne: {
              filter: { competitionId: rt.id, questionId: q.id, studentId: e.uid },
              update: { $set: { isCorrect: e.isCorrect, questionRank: e.questionRank, pointsAwarded: e.points } },
            },
          })),
          { ordered: false }
        );
      }
      await Participant.bulkWrite(
        [...rt.participants.values()].map((p) => ({
          updateOne: {
            filter: { competitionId: rt.id, studentId: p.id },
            update: { $set: { totalScore: p.score, correctAnswers: p.correct, answeredCount: p.answered, totalResponseTimeMs: p.totalMs, currentRank: p.rank } },
          },
        })),
        { ordered: false }
      );
      await Competition.updateOne({ _id: rt.id }, { phase: 'closed', currentQuestionIndex: idx, nextQuestionAt: new Date(rt.nextAt) });
    } catch (e) {
      log('persist close failed', e);
    }
  });
}

async function finish(rt) {
  clearTimeout(rt.timer);
  if (rt.status !== 'running') return;
  rt.status = 'completed';
  rt.phase = 'idle';
  rt.leaderboard = scoring.rankParticipants([...rt.participants.values()]);
  const io = getIO();
  const finalTop = top(rt);

  io.to(room(rt.id)).emit('competition:completed', { total: rt.total, leaderboard: finalTop, participantCount: rt.participants.size });
  for (const p of rt.participants.values()) {
    io.to(userRoom(p.id)).emit('me:final', { rank: p.rank, score: p.score, correct: p.correct, answered: p.answered, total: rt.total });
  }

  const completedAt = new Date();
  rt.persist = rt.persist.then(async () => {
    try {
      if (rt.participants.size) {
        await Result.bulkWrite(
          [...rt.participants.values()].map((p) => ({
            updateOne: {
              filter: { competitionId: rt.id, studentId: p.id },
              update: {
                $set: {
                  name: p.name, totalScore: p.score, correctAnswers: p.correct, totalAnswered: p.answered,
                  totalQuestions: rt.total, totalResponseTimeMs: p.totalMs, finalRank: p.rank, completedAt,
                },
              },
              upsert: true,
            },
          })),
          { ordered: false }
        );
      }
      await Competition.updateOne({ _id: rt.id }, { status: 'completed', phase: 'idle', endedAt: completedAt });
    } catch (e) {
      log('persist finish failed', e);
    }
  });

  setTimeout(() => runtimes.delete(rt.id), 10 * 60 * 1000).unref();
}

/* ------------------------------------------------------------------ host controls */

function assertHost(rt, hostId) {
  if (rt.hostId !== hostId) throw new HttpError(403, 'Only the host can do this');
}

function skip(rt, hostId) {
  assertHost(rt, hostId);
  if (rt.phase !== 'open') throw new HttpError(409, 'There is no open question to close');
  closeQuestion(rt);
}

function next(rt, hostId) {
  assertHost(rt, hostId);
  if (rt.status !== 'running' || rt.phase !== 'closed') throw new HttpError(409, 'Wait for the current question to close');
  openNext(rt);
}

function endNow(rt, hostId) {
  assertHost(rt, hostId);
  if (rt.status !== 'running') throw new HttpError(409, 'The competition is not running');
  if (rt.phase === 'open') closeQuestion(rt, { schedule: false });
  finish(rt);
}

async function cancel(rt, hostId) {
  assertHost(rt, hostId);
  if (!['waiting', 'running'].includes(rt.status)) throw new HttpError(409, 'This competition has already ended');
  clearTimeout(rt.timer);
  rt.status = 'cancelled';
  rt.phase = 'idle';
  await rt.persist;
  await Competition.updateOne({ _id: rt.id }, { status: 'cancelled', phase: 'idle', endedAt: new Date() });
  getIO().to(room(rt.id)).emit('competition:cancelled', {});
  setTimeout(() => runtimes.delete(rt.id), 60 * 1000).unref();
}

/* ------------------------------------------------------------------ recovery after a restart */

async function recoverRunning() {
  const comps = await Competition.find({ status: 'running' }).lean();
  for (const comp of comps) {
    try {
      const parts = await Participant.find({ competitionId: comp._id }).lean();
      const rt = createRuntime(comp, parts);
      await loadQuestions(rt, comp.questionIds);
      runtimes.set(rt.id, rt);

      if (rt.phase === 'open') {
        const saved = await Answer.find({ competitionId: comp._id, questionIndex: rt.index }).sort({ submissionOrder: 1 }).lean();
        for (const a of saved) rt.answers.set(String(a.studentId), { option: a.selectedOption, order: a.submissionOrder, at: +a.submittedAt, ms: a.responseTimeMs });
        rt.orderCounter = saved.length ? saved[saved.length - 1].submissionOrder : 0;
        const wait = Math.max(0, rt.endsAt - Date.now());
        rt.timer = setTimeout(() => closeQuestion(rt), wait);
      } else {
        rt.timer = setTimeout(() => openNext(rt), Math.max(0, (rt.nextAt || Date.now()) - Date.now()));
      }
      console.log(`[competition] recovered ${rt.joinCode} (question ${rt.index + 1}/${rt.total}, phase ${rt.phase})`);
    } catch (e) {
      log(`could not recover ${comp.joinCode}`, e);
    }
  }
}

module.exports = {
  getRuntime, requireRuntime, registerParticipant, attachConnection, detachConnection,
  buildState, participantList, markProgress, start, skip, next, endNow, cancel, recordAnswer, recoverRunning,
  room, hostRoom, userRoom, _runtimes: runtimes,
};
