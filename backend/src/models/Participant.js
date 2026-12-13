const mongoose = require("mongoose");

const participantSchema = new mongoose.Schema(
  {
    competitionId: { type: mongoose.Schema.Types.ObjectId, ref: "Competition", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    joinedAt: { type: Date, default: Date.now },
    connectionStatus: { type: String, enum: ["connected", "disconnected"], default: "disconnected" },
    totalScore: { type: Number, default: 0 },
    correctAnswers: { type: Number, default: 0 },
    answeredCount: { type: Number, default: 0 },
    totalResponseTimeMs: { type: Number, default: 0 }, // sum over correct answers (tie-breaker)
    currentRank: { type: Number, default: 0 },
  },
  { timestamps: false }
);

participantSchema.index({ competitionId: 1, studentId: 1 }, { unique: true });
participantSchema.index({ studentId: 1 });

module.exports = mongoose.model("Participant", participantSchema);
