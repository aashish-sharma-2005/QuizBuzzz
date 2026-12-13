/**
 * Scoring rules live ONLY in this file (SRS 17.4).
 * Default proposal: 1st correct = 10, 2nd = 8, 3rd = 6, later correct = 5, wrong/none = 0.
 */
const POINTS_BY_RANK = [10, 8, 6];
const POINTS_LATER = 5;

function pointsForRank(rank) {
  if (!rank || rank < 1) return 0;
  return POINTS_BY_RANK[rank - 1] ?? POINTS_LATER;
}

/**
 * @param answers [{ uid, option, order, ms }]  accepted answers for one question
 * @returns same objects + { isCorrect, questionRank, points } - correct answers ranked by acceptance order
 */
function evaluateQuestion(answers, correctOption) {
  const sorted = [...answers].sort((a, b) => a.order - b.order);
  let rank = 0;
  return sorted.map((a) => {
    const isCorrect = a.option === correctOption;
    const questionRank = isCorrect ? ++rank : 0;
    return { ...a, isCorrect, questionRank, points: pointsForRank(questionRank) };
  });
}

// Tie-breakers: higher score, more correct answers, lower total response time (SRS 3.9)
function compare(a, b) {
  return b.score - a.score || b.correct - a.correct || a.totalMs - b.totalMs || a.name.localeCompare(b.name);
}

/** Sorts participants and assigns `rank` (equal on all tie-breakers = same rank). Returns the sorted array. */
function rankParticipants(list) {
  const sorted = [...list].sort(compare);
  let prev = null;
  sorted.forEach((p, i) => {
    const tied = prev && prev.score === p.score && prev.correct === p.correct && prev.totalMs === p.totalMs;
    p.rank = tied ? prev.rank : i + 1;
    prev = p;
  });
  return sorted;
}

module.exports = { pointsForRank, evaluateQuestion, rankParticipants, compare };
