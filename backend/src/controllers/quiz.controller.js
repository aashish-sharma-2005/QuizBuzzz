const Quiz = require('../models/Quiz');
const Section = require('../models/Section');
const Question = require('../models/Question');
const Competition = require('../models/Competition');
const v = require('../utils/validators');
const { asyncHandler, HttpError } = require('../middleware/error');

async function ownQuiz(quizId, userId) {
  const quiz = await Quiz.findById(quizId);
  if (!quiz || String(quiz.createdBy) !== userId) throw new HttpError(404, 'Quiz not found');
  return quiz;
}

// Quizzes are locked while a competition built on them is running (SRS 3.2, 3.4)
async function assertNotLocked(quizId) {
  if (await Competition.exists({ quizId, status: 'running' })) {
    throw new HttpError(409, 'This quiz is being used in a live competition. Try again when it ends');
  }
}

// Returns a human-readable list of problems that would stop publishing
async function publishProblems(quiz) {
  const problems = [];
  const sections = await Section.find({ quizId: quiz._id }).lean();
  const questions = await Question.find({ quizId: quiz._id }).lean();
  if (!quiz.title?.trim()) problems.push('Add a quiz title');
  if (!sections.length) problems.push('Add at least one section');
  for (const s of sections) {
    const qs = questions.filter((q) => String(q.sectionId) === String(s._id));
    if (!qs.length) problems.push(`Section "${s.title}" has no questions`);
    qs.forEach((q, i) => {
      const bad = !q.questionText?.trim() || q.options.length < 2 || q.options.some((o) => !o.trim()) || !(q.correctOption >= 0 && q.correctOption < q.options.length);
      if (bad) problems.push(`Question ${i + 1} in "${s.title}" is incomplete`);
    });
  }
  return problems;
}

async function fullQuiz(quiz) {
  const sections = await Section.find({ quizId: quiz._id }).sort({ order: 1, _id: 1 }).lean();
  const questions = await Question.find({ quizId: quiz._id }).sort({ order: 1, _id: 1 }).lean();
  return {
    ...quiz.toObject(),
    sections: sections.map((s) => ({ ...s, questions: questions.filter((q) => String(q.sectionId) === String(s._id)) })),
  };
}

exports.list = asyncHandler(async (req, res) => {
  const quizzes = await Quiz.find({ createdBy: req.user.id }).sort({ updatedAt: -1 }).lean();
  const ids = quizzes.map((q) => q._id);
  const [qc, sc, live] = await Promise.all([
    Question.aggregate([{ $match: { quizId: { $in: ids } } }, { $group: { _id: '$quizId', n: { $sum: 1 } } }]),
    Section.aggregate([{ $match: { quizId: { $in: ids } } }, { $group: { _id: '$quizId', n: { $sum: 1 } } }]),
    Competition.aggregate([{ $match: { quizId: { $in: ids }, status: { $in: ['waiting', 'running'] } } }, { $group: { _id: '$quizId', n: { $sum: 1 } } }]),
  ]);
  const m = (arr) => new Map(arr.map((x) => [String(x._id), x.n]));
  const [qm, sm, lm] = [m(qc), m(sc), m(live)];
  res.json({
    quizzes: quizzes.map((q) => ({ ...q, questionCount: qm.get(String(q._id)) || 0, sectionCount: sm.get(String(q._id)) || 0, activeCompetitions: lm.get(String(q._id)) || 0 })),
  });
});

exports.create = asyncHandler(async (req, res) => {
  const body = v.quiz.parse(req.body);
  const quiz = await Quiz.create({ ...body, createdBy: req.user.id });
  res.status(201).json({ quiz });
});

exports.get = asyncHandler(async (req, res) => {
  res.json({ quiz: await fullQuiz(await ownQuiz(req.params.id, req.user.id)) });
});

exports.update = asyncHandler(async (req, res) => {
  const quiz = await ownQuiz(req.params.id, req.user.id);
  await assertNotLocked(quiz._id);
  Object.assign(quiz, v.quiz.parse(req.body));
  await quiz.save();
  res.json({ quiz });
});

exports.remove = asyncHandler(async (req, res) => {
  const quiz = await ownQuiz(req.params.id, req.user.id);
  if (await Competition.exists({ quizId: quiz._id, status: { $in: ['waiting', 'running'] } })) {
    throw new HttpError(409, 'End or cancel the active competition before deleting this quiz');
  }
  await Promise.all([Question.deleteMany({ quizId: quiz._id }), Section.deleteMany({ quizId: quiz._id })]);
  await quiz.deleteOne();
  res.json({ message: 'Quiz deleted' });
});

exports.publish = asyncHandler(async (req, res) => {
  const quiz = await ownQuiz(req.params.id, req.user.id);
  const problems = await publishProblems(quiz);
  if (problems.length) return res.status(422).json({ message: 'Fix these before publishing', problems });
  quiz.status = 'published';
  await quiz.save();
  res.json({ quiz });
});

exports.unpublish = asyncHandler(async (req, res) => {
  const quiz = await ownQuiz(req.params.id, req.user.id);
  await assertNotLocked(quiz._id);
  quiz.status = 'draft';
  await quiz.save();
  res.json({ quiz });
});

module.exports.helpers = { ownQuiz, assertNotLocked, publishProblems };
