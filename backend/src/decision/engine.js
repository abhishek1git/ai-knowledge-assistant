import { performance } from 'node:perf_hooks';
import { normalizeFacts } from './facts.js';
import { booleanRuleModel } from './models/booleanRuleModel.js';
import { tierChoiceModel } from './models/tierChoiceModel.js';
import { policySupportModel } from './models/scoreModels.js';

const MODEL_TIMEOUT_MS = 2000;

/** Runs one model with timeout + isolation: one failing model never takes the whole request down. */
async function runModel(model, input, id) {
  const started = performance.now();
  let timer;
  try {
    const output = await Promise.race([
      model.run(input),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('decision model timed out')), MODEL_TIMEOUT_MS); }),
    ]);
    return { id, model: model.name, type: model.type, status: 'ok', ms: Math.round(performance.now() - started), output };
  } catch (err) {
    return { id, model: model.name, type: model.type, status: 'error', ms: Math.round(performance.now() - started), error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Stage 1 (parallel): every atomic condition and every tier choice is independent → Promise.all.
 * Stage 2 (depends on stage 1): policy-support score and the overall combination.
 */
export async function runDecisions(plan) {
  const facts = normalizeFacts(plan.user_facts);

  const stage1 = await Promise.all([
    ...plan.conditions.map((c) => runModel(booleanRuleModel, { condition: c, facts }, c.id)),
    ...plan.choices.map((ch) => runModel(tierChoiceModel, { choice: ch, facts }, ch.id)),
  ]);

  const conditionRuns = stage1.filter((r) => r.type === 'boolean');
  const choiceRuns = stage1.filter((r) => r.type === 'choice');

  // Failed models are treated as "unknown", never as pass/fail.
  const conditionResults = conditionRuns.map((r) =>
    r.status === 'ok' ? r.output : { id: r.id, label: plan.conditions.find((c) => c.id === r.id)?.label, status: 'unknown', reason: `Decision model failed: ${r.error}` },
  );

  const score = await runModel(policySupportModel, { conditionResults }, 'policy-support');
  const combined = combine({ conditionResults, choices: choiceRuns.filter((r) => r.status === 'ok').map((r) => r.output), facts });

  return {
    facts,
    conditions: conditionResults,
    choices: choiceRuns.map((r) => (r.status === 'ok' ? r.output : { id: r.id, status: 'error', error: r.error })),
    policySupport: score.status === 'ok' ? score.output : null,
    combined,
    models: [...stage1, score].map(({ id, model, type, status, ms }) => ({ id, model, type, status, ms })),
  };
}

/** Application logic: combine independent decisions into one overall result. */
export function combine({ conditionResults, choices = [], facts = {} }) {
  const fail = conditionResults.filter((r) => r.status === 'fail');
  const unknown = conditionResults.filter((r) => r.status === 'unknown');
  const pass = conditionResults.filter((r) => r.status === 'pass');

  let verdict = 'not_applicable';
  if (conditionResults.length) {
    if (fail.length) verdict = 'not_eligible';
    else if (unknown.length) verdict = 'undetermined';
    else verdict = 'eligible';
  }
  return {
    verdict,
    passed: pass.map((r) => r.label),
    failed: fail.map((r) => r.label),
    missingFacts: [...new Set(unknown.map((r) => r.field).filter(Boolean))],
    category: choices.map((c) => ({ label: c.label, selected: c.selected, status: c.status })),
  };
}
