/**
 * System 1 model #1  Classification (Choice among question types).
 *
 * A tiny linear model: each label has weighted regex features; scores go through a softmax.
 * It is deterministic, costs ~0 ms and no tokens. Its output ROUTES the pipeline:
 *   multi_condition → run LLM decomposition + decision engine
 *   chitchat        → canned reply, no retrieval / no LLM
 *   others          → straight to grounded answer generation (with a type hint)
 */
export const QUESTION_TYPES = ['direct_info', 'policy', 'procedural', 'multi_condition', 'comparison', 'chitchat'];

const FEATURES = {
  chitchat: [
    [/^\s*(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|bye)\b[\s!.?]*$/i, 6],
  ],
  multi_condition: [
    [/\b(am i|can i|could i|do i|will i|would i|should i|are we|can we)\b.*\b(eligible|qualify|qualified|entitled|allowed|get|receive|apply|claim|work)\b/i, 3],
    [/\b(eligible|eligibility|qualif(y|ies)|entitled)\b/i, 2.5],
    [/\b(i am|i'm|i have|i've|my|i hold|we have)\b/i, 1.2],
    [/\b(gpa|year \d|\d+(st|nd|rd|th) year|year of study|\d+ years?|\d+ months?|credits?|salary|rating|score)\b/i, 1.5],
    [/\d+(\.\d+)?\s?(%|percent)/i, 1.2],
    [/\$\s?\d/i, 0.6],
    [/\b(and|but|while|although)\b.*\b(also|already|currently|still)\b/i, 0.8],
  ],
  comparison: [
    [/\b(compare|comparison|difference|differences|differ|versus|vs\.?|contrast)\b/i, 3],
    [/\bwhich (is|one|plan|option|has)\b.*\b(better|cheaper|higher|lower|more|less|longer|shorter)\b/i, 2.5],
    [/\b(better|cheaper|higher|lower|longer|shorter) (than)\b/i, 2],
    [/\bbetween\b.*\band\b/i, 1],
  ],
  procedural: [
    [/\bhow (do|can|should|to|does)\b.*\b(i|we|one)?\b/i, 1.6],
    [/\b(steps?|process|procedure|instructions?|apply|submit|request|file|appeal|register|enroll|claim)\b/i, 1.6],
    [/\bwhat (do|should) i do\b/i, 2],
  ],
  policy: [
    [/\b(policy|policies|rule|rules|regulation|allowed|permitted|prohibited|required|requirement|requirements|limit|maximum|minimum|deadline|refund|penalty|must|may i)\b/i, 1.8],
    [/\b(is it|are (we|students|employees)) (allowed|permitted|required)\b/i, 1.5],
  ],
  direct_info: [
    [/^\s*(what|when|where|who|which|how (much|many|long|old))\b/i, 1.2],
    [/\b(cost|fee|price|amount|date|deadline|address|hours|phone|email)\b/i, 1.0],
  ],
};

const softmax = (xs) => {
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp(x - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
};

export const questionClassifier = {
  name: 'question-classifier',
  type: 'choice',
  async run({ question }) {
    const raw = QUESTION_TYPES.map((label) =>
      (FEATURES[label] || []).reduce((sum, [re, w]) => sum + (re.test(question) ? w : 0), 0),
    );
    // Prior: unknown questions default to direct_info.
    raw[QUESTION_TYPES.indexOf('direct_info')] += 0.5;
    const probs = softmax(raw);
    const ranked = QUESTION_TYPES.map((label, i) => ({ label, p: probs[i] })).sort((a, b) => b.p - a.p);
    return {
      label: ranked[0].label,
      confidence: Number(ranked[0].p.toFixed(3)),
      scores: Object.fromEntries(ranked.map((r) => [r.label, Number(r.p.toFixed(3))])),
    };
  },
};
