const Quiz = require('../models/Quiz');
const Question = require('../models/Question');
const Competition = require('../models/Competition');
const Participant = require('../models/Participant');
const v = require('../utils/validators');
const svc = require('../services/competition.service');
const { generateJoinCode } = require('../utils/generateJoinCode');
const { publishProblems } = require('./quiz.controller').helpers;
const { asyncHandler, HttpError } = require('../middleware/error');

exports.create = asyncHandler(async (req, res) => {
  const { quizId } = v.z.object({ quizId: v.objectId }).parse(req.body);
  const quiz = await Quiz.findById(quizId);
  if (!quiz || String(quiz.createdBy) !== req.user.id) throw new HttpError(404, 'Quiz not found');
  if (quiz.status !== 'published') throw new HttpError(409, 'Publish the quiz before starting a competition');
  if ((await publishProblems(quiz)).length) throw new HttpError(409, 'This quiz has incomplete questions');
  const totalQuestions = await Question.countDocuments({ quizId });

  let comp;
  for (let i = 0; i < 5 && !comp; i++) {
    try {
      comp = await Competition.create({ quizId, quizTitle: quiz.title, hostId: req.user.id, joinCode: await generateJoinCode(), totalQuestions });
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
  }
  if (!comp) throw new HttpError(500, 'Could not generate a join code. Try again');
  res.status(201).json({ competition: comp });
});

exports.list = asyncHandler(async (req, res) => {
  const comps = await Competition.find({ hostId: req.user.id }).sort({ createdAt: -1 }).limit(100).lean();
  const counts = await Participant.aggregate([
    { $match: { competitionId: { $in: comps.map((c) => c._id) } } },
    { $group: { _id: '$competitionId', n: { $sum: 1 } } },
  ]);
  const m = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({ competitions: comps.map((c) => ({ ...c, participantCount: m.get(String(c._id)) || 0 })) });
});

exports.get = asyncHandler(async (req, res) => {
  const comp = await Competition.findById(req.params.id).lean();
  if (!comp || String(comp.hostId) !== req.user.id) throw new HttpError(404, 'Competition not found');
  res.json({ competition: comp, participantCount: await Participant.countDocuments({ competitionId: comp._id }) });
});

// Student: check a code before joining
exports.lookup = asyncHandler(async (req, res) => {
  const { code } = v.joinCode.parse({ code: req.params.code });
  const comp = await Competition.findOne({ joinCode: code }).lean();
  if (!comp) throw new HttpError(404, 'That code does not match any competition');
  res.json({ title: comp.quizTitle, status: comp.status, totalQuestions: comp.totalQuestions });
});

// Student: join the lobby (membership is stored here, the socket verifies it later)
exports.join = asyncHandler(async (req, res) => {
  const { code } = v.joinCode.parse(req.body);
  const rt = await svc.registerParticipant(code, req.user);
  res.json({ competitionId: rt.id, title: rt.title, status: rt.status });
});

// Student: competitions I can still get back into (waiting or running)
exports.active = asyncHandler(async (req, res) => {
  const mine = await Participant.find({ studentId: req.user.id }).select('competitionId').lean();
  const comps = await Competition.find({ _id: { $in: mine.map((m) => m.competitionId) }, status: { $in: ['waiting', 'running'] } })
    .sort({ createdAt: -1 }).limit(5).lean();
  res.json({ competitions: comps.map((c) => ({ id: c._id, title: c.quizTitle, status: c.status, joinCode: c.joinCode })) });
});
