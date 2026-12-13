const Section = require('../models/Section');
const Question = require('../models/Question');
const v = require('../utils/validators');
const { asyncHandler, HttpError } = require('../middleware/error');
const { ownQuiz, assertNotLocked } = require('./quiz.controller').helpers;

async function ownSection(id, userId) {
  const section = await Section.findById(id);
  if (!section) throw new HttpError(404, 'Section not found');
  const quiz = await ownQuiz(section.quizId, userId);
  return { section, quiz };
}

exports.create = asyncHandler(async (req, res) => {
  const quiz = await ownQuiz(req.params.quizId, req.user.id);
  await assertNotLocked(quiz._id);
  const body = v.section.parse(req.body);
  const order = await Section.countDocuments({ quizId: quiz._id });
  const section = await Section.create({ ...body, quizId: quiz._id, order });
  res.status(201).json({ section });
});

exports.update = asyncHandler(async (req, res) => {
  const { section, quiz } = await ownSection(req.params.id, req.user.id);
  await assertNotLocked(quiz._id);
  Object.assign(section, v.section.parse(req.body));
  await section.save();
  res.json({ section });
});

exports.remove = asyncHandler(async (req, res) => {
  const { section, quiz } = await ownSection(req.params.id, req.user.id);
  await assertNotLocked(quiz._id);
  await Question.deleteMany({ sectionId: section._id });
  await section.deleteOne();
  res.json({ message: 'Section deleted' });
});

exports.reorder = asyncHandler(async (req, res) => {
  const quiz = await ownQuiz(req.params.quizId, req.user.id);
  await assertNotLocked(quiz._id);
  const ids = v.z.array(v.objectId).parse(req.body.ids);
  await Section.bulkWrite(ids.map((id, order) => ({ updateOne: { filter: { _id: id, quizId: quiz._id }, update: { order } } })));
  res.json({ message: 'Order saved' });
});
