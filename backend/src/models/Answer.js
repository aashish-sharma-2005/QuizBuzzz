const mongoose = require("mongoose");

const answerSchema = new mongoose.Schema({
  competitionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  questionIndex: { type: Number, required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  selectedOption: { type: Number, required: true },
  isCorrect: { type: Boolean, default: false },
  submittedAt: { type: Date, required: true }, // server timestamp only
  responseTimeMs: { type: Number, required: true },
  submissionOrder: { type: Number, required: true },
  questionRank: { type: Number, default: 0 }, // rank among correct answers (0 = not correct)
  pointsAwarded: { type: Number, default: 0 },
});

// One answer per competition / question / student (SRS 3.8, 17.3)
answerSchema.index({ competitionId: 1, questionId: 1, studentId: 1 }, { unique: true });
answerSchema.index({ competitionId: 1, studentId: 1 });

module.exports = mongoose.model("Answer", answerSchema);
