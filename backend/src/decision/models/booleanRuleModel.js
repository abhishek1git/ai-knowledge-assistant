import { coerce, normalizeKey } from '../facts.js';

/**
 * System 1 model #2  Boolean.
 * Evaluates ONE atomic condition ("gpa >= 3.5") against the user's stated facts.
 * Pure function: same input → same output, auditable, no LLM involved at decision time.
 * Result is tri-state so missing information is surfaced instead of guessed:
 *   pass | fail | unknown
 */
export function evaluateCondition(cond, facts) {
  const field = normalizeKey(cond.field);
  const actual = facts[field];
  if (actual === undefined || actual === null) {
    return { id: cond.id, label: cond.label, field, status: 'unknown', reason: `Missing fact: ${field}` };
  }

  let expected = cond.value;
  if (Array.isArray(expected)) expected = expected.map(coerce);
  else expected = coerce(expected);

  const eq = (a, b) => (typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b);
  const num = (x) => (typeof x === 'number' ? x : NaN);
  let pass;

  switch (cond.operator) {
    case '>=': pass = num(actual) >= num(expected); break;
    case '>': pass = num(actual) > num(expected); break;
    case '<=': pass = num(actual) <= num(expected); break;
    case '<': pass = num(actual) < num(expected); break;
    case '==': pass = eq(actual, expected); break;
    case '!=': pass = !eq(actual, expected); break;
    case 'in': pass = Array.isArray(expected) && expected.some((e) => eq(actual, e)); break;
    case 'not_in': pass = Array.isArray(expected) && !expected.some((e) => eq(actual, e)); break;
    case 'between': pass = Array.isArray(expected) && expected.length === 2 && num(actual) >= num(expected[0]) && num(actual) <= num(expected[1]); break;
    default:
      return { id: cond.id, label: cond.label, field, status: 'unknown', reason: `Unsupported operator: ${cond.operator}` };
  }

  // Comparing a non-number with a numeric operator is not a real failure; it is unusable input.
  if (['>=', '>', '<=', '<', 'between'].includes(cond.operator) && Number.isNaN(num(actual))) {
    return { id: cond.id, label: cond.label, field, status: 'unknown', reason: `Fact "${field}" is not a number` };
  }
  return { id: cond.id, label: cond.label, field, status: pass ? 'pass' : 'fail', actual, operator: cond.operator, expected };
}

export const booleanRuleModel = {
  name: 'boolean-rule-evaluator',
  type: 'boolean',
  async run({ condition, facts }) {
    return evaluateCondition(condition, facts);
  },
};
