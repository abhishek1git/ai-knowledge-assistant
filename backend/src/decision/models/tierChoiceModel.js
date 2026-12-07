import { evaluateCondition } from './booleanRuleModel.js';

/**
 * System 1 model #3  Choice.
 * Picks which policy category/tier applies, e.g. Gold / Silver / Bronze.
 * Options arrive ordered best-first; the first option whose conditions ALL pass is chosen.
 * If a better option is blocked only by missing facts, the choice is "undetermined" rather than a guess.
 */
export const tierChoiceModel = {
  name: 'tier-choice',
  type: 'choice',
  async run({ choice, facts }) {
    const evaluated = choice.options.map((opt) => {
      const results = opt.conditions.map((c, i) => evaluateCondition({ ...c, id: c.id || `${choice.id}.${opt.name}.${i}` }, facts));
      const status = results.some((r) => r.status === 'fail') ? 'fail' : results.some((r) => r.status === 'unknown') ? 'unknown' : 'pass';
      return { name: opt.name, status, results };
    });
    const firstPass = evaluated.findIndex((o) => o.status === 'pass');
    const blockerAbove = evaluated.slice(0, firstPass === -1 ? evaluated.length : firstPass).some((o) => o.status === 'unknown');
    return {
      id: choice.id,
      label: choice.label,
      selected: firstPass === -1 ? null : evaluated[firstPass].name,
      status: blockerAbove ? 'undetermined' : firstPass === -1 ? 'none_apply' : 'selected',
      options: evaluated.map((o) => ({ name: o.name, status: o.status })),
    };
  },
};
