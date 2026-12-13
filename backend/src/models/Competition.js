const mongoose = require("mongoose");

const competitionSchema = new mongoose.Schema(
  {
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", required: true, index: true },
    quizTitle: { type: String, required: true }, // snapshot so history survives quiz deletion
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    joinCode: { type: String, required: true, unique: true },
    status: { type: String, enum: ["waiting", "running", "completed", "cancelled"], default: "waiting", index: true },
    phase: { type: String, enum: ["idle", "starting", "open", "closed"], default: "idle" },
    questionIds: [{ type: mongoose.Schema.Types.ObjectId }], // snapshot taken at start
    totalQuestions: { type: Number, default: 0 },
    currentQuestionIndex: { type: Number, default: -1 },
    questionStartedAt: Date,
    questionEndsAt: Date,
    nextQuestionAt: Date,
    startedAt: Date,
    endedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model("Competition", competitionSchema);
