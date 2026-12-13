const Competition = require('../models/Competition');
const Participant = require('../models/Participant');
const Question = require('../models/Question');
const Answer = require('../models/Answer');
const Result = require('../models/Result');
const { asyncHandler, HttpError } = require('../middleware/error');

async function hostedCompetition(id, userId) {
  const comp = await Competition.findById(id).lean();
  if (!comp || String(comp.hostId) !== userId) throw new HttpError(404, 'Competition not found');
  return comp;
}

async function standings(comp) {
  if (comp.status === 'completed') {
    const rows = await Result.find({ competitionId: comp._id }).sort({ finalRank: 1, name: 1 }).lean();
    return rows.map((r) => ({ studentId: r.studentId, name: r.name, score: r.totalScore, correct: r.correctAnswers, answered: r.totalAnswered, totalMs: r.totalResponseTimeMs, rank: r.finalRank }));
  }
  const rows = await Participant.find({ competitionId: comp._id }).sort({ currentRank: 1, name: 1 }).lean();
  return rows.map((p) => ({ studentId: p.studentId, name: p.name, score: p.totalScore, correct: p.correctAnswers, answered: p.answeredCount, totalMs: p.totalResponseTimeMs, rank: p.currentRank }));
}

// Per-question review (correct answers are revealed only after the competition has ended)
async function review(comp, studentId) {
  const [answers, questions] = await Promise.all([
    Answer.find({ competitionId: comp._id, studentId }).lean(),
    Question.find({ _id: { $in: comp.questionIds } }).lean(),
  ]);
  const qMap = new Map(questions.map((q) => [String(q._id), q]));
  const aMap = new Map(answers.map((a) => [String(a.questionId), a]));
  return comp.questionIds.map((id, i) => {
    const q = qMap.get(String(id));
    const a = aMap.get(String(id));
    return {
      index: i,
      questionText: q ? q.questionText : '(question removed)',
      options: q ? q.options : [],
      correctOption: q ? q.correctOption : null,
      selected: a ? a.selectedOption : null,
      isCorrect: a ? a.isCorrect : false,
      points: a ? a.pointsAwarded : 0,
      responseTimeMs: a ? a.responseTimeMs : null,
      questionRank: a ? a.questionRank : 0,
    };
  });
}

exports.forCompetition = asyncHandler(async (req, res) => {
  const comp = await hostedCompetition(req.params.id, req.user.id);
  const rows = await standings(comp);
  const [questions, stats] = await Promise.all([
    Question.find({ _id: { $in: comp.questionIds } }).lean(),
    Answer.aggregate([
      { $match: { competitionId: comp._id } },
      { $group: { _id: '$questionIndex', answered: { $sum: 1 }, correct: { $sum: { $cond: ['$isCorrect', 1, 0] } }, avgMs: { $avg: '$responseTimeMs' } } },
    ]),
  ]);
  const qMap = new Map(questions.map((q) => [String(q._id), q]));
  const sMap = new Map(stats.map((s) => [s._id, s]));
  const questionStats = comp.questionIds.map((id, i) => {
    const q = qMap.get(String(id));
    const s = sMap.get(i);
    return { index: i, questionText: q ? q.questionText : '', answered: s ? s.answered : 0, correct: s ? s.correct : 0, avgMs: s ? Math.round(s.avgMs) : null };
  });
  res.json({ competition: comp, standings: rows, questionStats });
});

exports.studentReview = asyncHandler(async (req, res) => {
  const comp = await hostedCompetition(req.params.id, req.user.id);
  res.json({ review: await review(comp, req.params.studentId) });
});

exports.csv = asyncHandler(async (req, res) => {
  const comp = await hostedCompetition(req.params.id, req.user.id);
  const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = ['Rank,Name,Score,Correct,Answered,Total response time (s)'];
  for (const r of await standings(comp)) lines.push([r.rank, esc(r.name), r.score, r.correct, r.answered, (r.totalMs / 1000).toFixed(1)].join(','));
  res.set({ 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="quizbuzz-${comp.joinCode}.csv"` });
  res.send(lines.join('\n'));
});

exports.myHistory = asyncHandler(async (req, res) => {
  const results = await Result.find({ studentId: req.user.id }).sort({ completedAt: -1 }).limit(100).lean();
  const comps = await Competition.find({ _id: { $in: results.map((r) => r.competitionId) } }).select('quizTitle').lean();
  const title = new Map(comps.map((c) => [String(c._id), c.quizTitle]));
  const sizes = await Result.aggregate([
    { $match: { competitionId: { $in: results.map((r) => r.competitionId) } } },
    { $group: { _id: '$competitionId', n: { $sum: 1 } } },
  ]);
  const size = new Map(sizes.map((s) => [String(s._id), s.n]));
  res.json({
    results: results.map((r) => ({ ...r, competitionId: r.competitionId, title: title.get(String(r.competitionId)) || 'Quiz', players: size.get(String(r.competitionId)) || 0 })),
  });
});

exports.myResult = asyncHandler(async (req, res) => {
  const comp = await Competition.findById(req.params.id).lean();
  const result = comp && (await Result.findOne({ competitionId: comp._id, studentId: req.user.id }).lean());
  if (!comp || !result) throw new HttpError(404, 'Result not found');
  const board = await Result.find({ competitionId: comp._id }).sort({ finalRank: 1, name: 1 }).limit(10).lean();
  const players = await Result.countDocuments({ competitionId: comp._id });
  res.json({
    title: comp.quizTitle,
    result,
    players,
    leaderboard: board.map((b) => ({ userId: String(b.studentId), name: b.name, score: b.totalScore, correct: b.correctAnswers, rank: b.finalRank })),
    review: await review(comp, req.user.id),
  });
});
