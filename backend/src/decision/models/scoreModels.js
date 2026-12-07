/**
 * System 1 model #4  Score.
 *
 * evidenceScoreModel  – how well does retrieved text cover the question? (gates "answer vs. unable to answer")
 * policySupportModel  – how strongly do the user's facts satisfy the policy conditions? (0..1)
 */
export const evidenceScoreModel = {
  name: 'evidence-score',
  type: 'score',
  async run({ weightedCoverage, topRank }) {
    // Coverage of the question's distinctive terms in the best chunks dominates (85%): an on-topic
    // question should find ITS vocabulary in the documents. Match strength of the best chunk adds 15%.
    const rankSignal = Math.min(1, topRank * 2);
    const score = 0.85 * weightedCoverage + 0.15 * rankSignal;
    return { score: Number(score.toFixed(3)), weightedCoverage: Number(weightedCoverage.toFixed(3)), rankSignal: Number(rankSignal.toFixed(3)) };
  },
};

export const policySupportModel = {
  name: 'policy-support',
  type: 'score',
  async run({ conditionResults }) {
    const total = conditionResults.length;
    if (!total) return { score: null };
    const pass = conditionResults.filter((r) => r.status === 'pass').length;
    const unknown = conditionResults.filter((r) => r.status === 'unknown' || r.status === 'error').length;
    return { score: Number(((pass + 0.5 * unknown) / total).toFixed(3)), pass, fail: total - pass - unknown, unknown };
  },
};
