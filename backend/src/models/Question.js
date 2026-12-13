const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema(
  {
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", required: true, index: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: "Section", required: true, index: true },
    questionText: { type: String, required: true, trim: true, maxlength: 500 },
    options: { type: [String], validate: (v) => v.length >= 2 && v.length <= 6 },
    correctOption: { type: Number, required: true, min: 0 },
    points: { type: Number, default: 10 }, // optional; the scoring service owns the real rules
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Question", questionSchema);
