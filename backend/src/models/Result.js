const mongoose = require("mongoose");

const resultSchema = new mongoose.Schema({
  competitionId: { type: mongoose.Schema.Types.ObjectId, ref: "Competition", required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true },
  totalScore: { type: Number, default: 0 },
  correctAnswers: { type: Number, default: 0 },
  totalAnswered: { type: Number, default: 0 },
  totalQuestions: { type: Number, default: 0 },
  totalResponseTimeMs: { type: Number, default: 0 },
  finalRank: { type: Number, default: 0 },
  completedAt: { type: Date, default: Date.now },
});

resultSchema.index({ competitionId: 1, studentId: 1 }, { unique: true });
resultSchema.index({ studentId: 1, completedAt: -1 });
resultSchema.index({ competitionId: 1, finalRank: 1 });

module.exports = mongoose.model("Result", resultSchema);
