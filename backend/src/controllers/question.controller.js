const Section = require('../models/Section');
const Question = require('../models/Question');
const v = require('../utils/validators');
const { asyncHandler, HttpError } = require('../middleware/error');
const { ownQuiz, assertNotLocked } = require('./quiz.controller').helpers;

exports.create = asyncHandler(async (req, res) => {
  const section = await Section.findById(req.params.sectionId);
  if (!section) throw new HttpError(404, 'Section not found');
  const quiz = await ownQuiz(section.quizId, req.user.id);
  await assertNotLocked(quiz._id);
  const body = v.question.parse(req.body);
  const order = await Question.countDocuments({ sectionId: section._id });
  const question = await Question.create({ ...body, quizId: quiz._id, sectionId: section._id, order });
  res.status(201).json({ question });
});

exports.update = asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id);
  if (!question) throw new HttpError(404, 'Question not found');
  const quiz = await ownQuiz(question.quizId, req.user.id);
  await assertNotLocked(quiz._id);
  Object.assign(question, v.question.parse(req.body));
  await question.save();
  res.json({ question });
});

exports.remove = asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id);
  if (!question) throw new HttpError(404, 'Question not found');
  const quiz = await ownQuiz(question.quizId, req.user.id);
  await assertNotLocked(quiz._id);
  await question.deleteOne();
  res.json({ message: 'Question deleted' });
});
