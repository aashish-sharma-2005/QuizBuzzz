const Answer = require("../models/Answer");

/**
 * Validates and records an answer in memory (the hot path - no DB round trip).
 * Everything is synchronous, so Node's single thread makes "one answer per participant" and
 * the submission order race-free. The DB unique index is the second line of defence.
 */
function recordAnswer(rt, userId, questionIndex, option) {
  if (rt.status !== "running") return reject("not_running", "The competition is not running");
  if (!rt.participants.has(userId)) return reject("not_participant", "You have not joined this competition");
  if (rt.phase !== "open" || questionIndex !== rt.index) return reject("closed", "This question is closed");
  const now = Date.now(); // server clock is the only clock that counts
  if (now > rt.endsAt) return reject("late", "Too late - time is up");
  if (!Number.isInteger(option) || option < 0 || option >= rt.questions[rt.index].options.length) {
    return reject("invalid", "Invalid option");
  }
  if (rt.answers.has(userId)) return reject("duplicate", "You already answered this question");

  const order = ++rt.orderCounter;
  rt.answers.set(userId, { option, order, at: now, ms: now - rt.startedAt });
  const q = rt.questions[rt.index];
  rt.pending.push({
    competitionId: rt.id,
    questionId: q.id,
    questionIndex: rt.index,
    studentId: userId,
    selectedOption: option,
    isCorrect: option === q.correct,
    submittedAt: new Date(now),
    responseTimeMs: now - rt.startedAt,
    submissionOrder: order,
  });
  scheduleFlush(rt);
  return { ok: true, status: "accepted" };
}

function reject(reason, message) {
  return { ok: false, status: "rejected", reason, message };
}

function scheduleFlush(rt) {
  if (rt.flushTimer) return;
  rt.flushTimer = setTimeout(() => {
    rt.flushTimer = null;
    flushAnswers(rt);
  }, 400);
}

/** Batch-inserts raw answers. Serialised per competition so close-time updates always run after inserts. */
function flushAnswers(rt) {
  rt.persist = rt.persist.then(async () => {
    if (!rt.pending.length) return;
    const docs = rt.pending.splice(0, rt.pending.length);
    try {
      await Answer.insertMany(docs, { ordered: false });
    } catch (err) {
      const onlyDuplicates = err.writeErrors && err.writeErrors.length && err.writeErrors.every((e) => e.code === 11000);
      if (err.code !== 11000 && !onlyDuplicates) {
        console.error("[answers] insert failed", err.message);
      }
    }
  });
  return rt.persist;
}

module.exports = { recordAnswer, flushAnswers };
