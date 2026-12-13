/**
 * Integration tests covering the SRS sample test cases. Needs a running MongoDB (MONGO_URI).
 *   npm test
 */
process.env.QUESTION_DURATION_MS = '1500';
process.env.BREAK_MS = '600';
process.env.START_COUNTDOWN_MS = '300';
process.env.BCRYPT_ROUNDS = '4';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/quizbuzz_test';

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const mongoose = require('mongoose');
const { io: ioc } = require('socket.io-client');

const connectDB = require('../src/config/db');
const { initSocket } = require('../src/config/socket');
const app = require('../src/app');
const svc = require('../src/services/competition.service');
const scoring = require('../src/services/scoring.service');

let server, base, T, S1, S2, comp;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const emit = (s, ev, p) => new Promise((r) => s.emit(ev, p, r));
const sock = (token) => new Promise((res, rej) => { const s = ioc(base, { auth: { token }, transports: ['websocket'], reconnection: false }); s.on('connect', () => res(s)); s.on('connect_error', rej); });
const once = (s, ev) => new Promise((r) => s.once(ev, r));
async function api(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(base + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

test.before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = http.createServer(app); initSocket(server);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { server.close(); await mongoose.connection.close(); process.exit(0); });

test('scoring: speed ranks 10/8/6/5 and wrong answers earn 0 (TC-14, TC-15)', () => {
  const r = scoring.evaluateQuestion([
    { uid: 'a', option: 1, order: 3, ms: 3 }, { uid: 'b', option: 0, order: 1, ms: 1 },
    { uid: 'c', option: 1, order: 2, ms: 2 }, { uid: 'd', option: 1, order: 4, ms: 4 }, { uid: 'e', option: 1, order: 5, ms: 5 },
  ], 1);
  const pts = Object.fromEntries(r.map((x) => [x.uid, x.points]));
  assert.deepStrictEqual(pts, { b: 0, c: 10, a: 8, d: 6, e: 5 });
});

test('auth: register, duplicate email, login, role guard (TC-01..04)', async () => {
  const reg = (name, role, email = `${name}@t.io`) => api('/auth/register', { method: 'POST', body: { name, email, password: 'secret12', role } });
  const t = await reg('Teacher', 'teacher'); assert.strictEqual(t.status, 201); T = t.data;
  S1 = (await reg('Alice', 'student')).data; S2 = (await reg('Bob', 'student')).data;
  assert.strictEqual((await reg('Teacher', 'teacher')).status, 409);
  const bad = await api('/auth/login', { method: 'POST', body: { email: 'Teacher@t.io', password: 'nope' } }); assert.strictEqual(bad.status, 401);
  const ok = await api('/auth/login', { method: 'POST', body: { email: 'teacher@t.io', password: 'secret12' } }); assert.strictEqual(ok.status, 200);
  const forbidden = await api('/quizzes', { method: 'POST', token: S1.token, body: { title: 'x quiz' } }); assert.strictEqual(forbidden.status, 403);
});

test('quiz: cannot publish incomplete quiz, can publish valid quiz (TC-05, TC-06)', async () => {
  const q = (await api('/quizzes', { method: 'POST', token: T.token, body: { title: 'Science' } })).data.quiz;
  const sec = (await api(`/quizzes/${q._id}/sections`, { method: 'POST', token: T.token, body: { title: 'Basics' } })).data.section;
  assert.strictEqual((await api(`/quizzes/${q._id}/publish`, { method: 'POST', token: T.token })).status, 422);
  const badQ = await api(`/sections/${sec._id}/questions`, { method: 'POST', token: T.token, body: { questionText: 'Two options same?', options: ['a', 'a'], correctOption: 0 } });
  assert.strictEqual(badQ.status, 400);
  await api(`/sections/${sec._id}/questions`, { method: 'POST', token: T.token, body: { questionText: 'Capital of France?', options: ['Paris', 'Rome', 'Oslo'], correctOption: 0 } });
  await api(`/sections/${sec._id}/questions`, { method: 'POST', token: T.token, body: { questionText: '2 + 2 = ?', options: ['3', '4'], correctOption: 1 } });
  assert.strictEqual((await api(`/quizzes/${q._id}/publish`, { method: 'POST', token: T.token })).status, 200);
  comp = (await api('/competitions', { method: 'POST', token: T.token, body: { quizId: q._id } })).data.competition;
  assert.match(comp.joinCode, /^[A-Z2-9]{6}$/);
});

test('join: invalid code rejected, valid code joins (TC-07, TC-08)', async () => {
  assert.strictEqual((await api('/competitions/join', { method: 'POST', token: S1.token, body: { code: 'ZZZZZZ' } })).status, 404);
  assert.strictEqual((await api('/competitions/join', { method: 'POST', token: S1.token, body: { code: comp.joinCode } })).status, 200);
  assert.strictEqual((await api('/competitions/join', { method: 'POST', token: S2.token, body: { code: comp.joinCode.toLowerCase() } })).status, 200);
});

test('socket: unauthenticated connection is rejected (TC-20)', async () => {
  await assert.rejects(sock('not-a-token'));
  await assert.rejects(sock(undefined));
});

test('live flow: same question for all, late/duplicate rejected, ranking, reconnect, results', async () => {
  const a = await sock(S1.token), b = await sock(S2.token), h = await sock(T.token);
  const enter = await emit(a, 'competition:enter', { competitionId: comp._id }); assert.ok(enter.ok);
  await emit(b, 'competition:enter', { competitionId: comp._id });
  assert.ok((await emit(h, 'host:join', { competitionId: comp._id })).ok);
  assert.strictEqual((await emit(a, 'host:start', { competitionId: comp._id })).ok, false); // student cannot start

  const qa = once(a, 'question:open'), qb = once(b, 'question:open');
  assert.ok((await emit(h, 'host:start', { competitionId: comp._id })).ok);
  const [q1a, q1b] = await Promise.all([qa, qb]);
  assert.deepStrictEqual(q1a.text, q1b.text); // TC-10
  assert.ok(!('correct' in q1a) && !('correctOption' in q1a) && q1a.endsAt > Date.now());

  // Alice correct first, Bob correct second, Bob duplicate
  assert.strictEqual((await emit(a, 'answer:submit', { competitionId: comp._id, questionIndex: 0, option: 0 })).status, 'accepted'); // TC-11
  assert.strictEqual((await emit(b, 'answer:submit', { competitionId: comp._id, questionIndex: 0, option: 0 })).status, 'accepted');
  assert.strictEqual((await emit(b, 'answer:submit', { competitionId: comp._id, questionIndex: 0, option: 1 })).reason, 'duplicate'); // TC-13

  // TC-18: Bob reconnects mid-question and recovers state incl. his own choice
  b.close(); const b2 = await sock(S2.token);
  const sync = await emit(b2, 'competition:sync', { competitionId: comp._id });
  assert.strictEqual(sync.state.question.text, q1a.text); assert.strictEqual(sync.state.answered, true); assert.strictEqual(sync.state.selected, 0);

  const closed = await once(a, 'question:closed'); // TC-16
  assert.strictEqual(closed.correctOption, 0); assert.deepStrictEqual(closed.counts, [2, 0, 0]);
  assert.strictEqual((await emit(a, 'answer:submit', { competitionId: comp._id, questionIndex: 0, option: 0 })).ok, false); // TC-12 late

  // question 2: Alice answers wrong, Bob right
  const q2 = await once(a, 'question:open'); assert.strictEqual(q2.index, 1);
  await emit(a, 'answer:submit', { competitionId: comp._id, questionIndex: 1, option: 0 });
  await emit(b2, 'answer:submit', { competitionId: comp._id, questionIndex: 1, option: 1 });
  const done = await once(a, 'competition:completed'); // TC-19
  const board = done.leaderboard;
  assert.deepStrictEqual(board.map((p) => [p.name, p.score, p.rank]), [['Bob', 18, 1], ['Alice', 10, 2]]); // TC-17
  await sleep(500);

  const mine = await api(`/results/me/${comp._id}`, { token: S1.token });
  assert.strictEqual(mine.data.result.finalRank, 2); assert.strictEqual(mine.data.review.length, 2);
  assert.strictEqual(mine.data.review[0].correctOption, 0);
  assert.strictEqual((await api(`/results/competition/${comp._id}`, { token: S1.token })).status, 403);
  const teacherView = await api(`/results/competition/${comp._id}`, { token: T.token });
  assert.strictEqual(teacherView.data.standings.length, 2); assert.strictEqual(teacherView.data.questionStats[0].answered, 2);
  [a, b2, h].forEach((s) => s.close());
});

test('recovery: a running competition survives a server restart', async () => {
  const q = (await api('/quizzes', { method: 'POST', token: T.token, body: { title: 'Recovery' } })).data.quiz;
  const sec = (await api(`/quizzes/${q._id}/sections`, { method: 'POST', token: T.token, body: { title: 'S' } })).data.section;
  for (let i = 0; i < 2; i++) await api(`/sections/${sec._id}/questions`, { method: 'POST', token: T.token, body: { questionText: `Question ${i}?`, options: ['a', 'b'], correctOption: 0 } });
  await api(`/quizzes/${q._id}/publish`, { method: 'POST', token: T.token });
  const c = (await api('/competitions', { method: 'POST', token: T.token, body: { quizId: q._id } })).data.competition;
  await api('/competitions/join', { method: 'POST', token: S1.token, body: { code: c.joinCode } });
  const a = await sock(S1.token), h = await sock(T.token);
  await emit(a, 'competition:enter', { competitionId: c._id }); await emit(h, 'host:join', { competitionId: c._id });
  const open = once(a, 'question:open'); await emit(h, 'host:start', { competitionId: c._id }); await open;
  await emit(a, 'answer:submit', { competitionId: c._id, questionIndex: 0, option: 0 });
  await sleep(700); // let the batched write reach MongoDB

  const old = svc._runtimes.get(c._id); clearTimeout(old.timer); svc._runtimes.clear(); // "crash"
  await svc.recoverRunning();
  const sync = await emit(a, 'competition:sync', { competitionId: c._id });
  assert.strictEqual(sync.state.status, 'running'); assert.strictEqual(sync.state.answered, true);
  assert.ok(sync.state.question.endsAt > Date.now() - 50);
  assert.strictEqual((await emit(a, 'answer:submit', { competitionId: c._id, questionIndex: 0, option: 1 })).reason, 'duplicate');
  const closed = await once(a, 'question:closed'); assert.strictEqual(closed.answeredCount, 1);
  await emit(h, 'host:end', { competitionId: c._id });
  await sleep(300); a.close(); h.close();
});
