import { z } from 'zod';
import { env } from '../config/env.js';
import { OPERATORS } from '../decision/facts.js';
import { complete } from './client.js';

const condition = z.object({
  id: z.string().optional(),
  label: z.string().min(1).max(200),
  field: z.string().min(1).max(60),
  operator: z.enum(OPERATORS),
  value: z.any(),
});

const planSchema = z.object({
  needs_decisions: z.boolean(),
  user_facts: z.record(z.any()).default({}),
  conditions: z.array(condition).max(12).default([]),
  choices: z
    .array(z.object({
      id: z.string().optional(),
      label: z.string().min(1).max(200),
      options: z.array(z.object({ name: z.string().min(1), conditions: z.array(condition).max(8) })).min(1).max(6),
    }))
    .max(3)
    .default([]),
});

const SYSTEM = `You are the question-understanding step of a policy assistant. You do NOT answer the question and you do NOT decide eligibility.
Your only job is to convert the user's question plus the provided policy excerpts into structured inputs for deterministic decision models.

Return ONE JSON object and nothing else:
{
  "needs_decisions": boolean,            // true only if the question asks whether/which/how much applies to the user's specific situation
  "user_facts": { "snake_case_field": value },   // ONLY facts the user explicitly stated (numbers as numbers, yes/no as booleans)
  "conditions": [ { "label": "human readable rule", "field": "snake_case_field", "operator": ">=|>|<=|<|==|!=|in|not_in|between", "value": <number|string|boolean|array> } ],
  "choices": [ { "label": "what is being chosen", "options": [ { "name": "Gold", "conditions": [ ...same shape... ] } ] } ]
}

Rules:
- "conditions" are requirements that must ALL hold, copied from the excerpts. Never invent thresholds that are not in the excerpts.
- Express exclusions as positive requirements (e.g. "existing sports award covers less than 50% of tuition" → field sports_award_percent, operator "<", value 50).
- A field name used in "conditions" must be the SAME name used in "user_facts" when the user supplied that fact.
- Do NOT put a user fact in user_facts if the user did not state it (leave it out so the system can ask for it).
- "choices" is only for questions about which tier/category/amount applies; list options best-first.
- If the question does not need decisions, return {"needs_decisions": false, "user_facts": {}, "conditions": [], "choices": []}.`;

const sourcesBlock = (chunks) => chunks.map((c) => `[${c.ref}] ${c.document}, page ${c.page}\n${c.content}`).join('\n\n');

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('no JSON object in model output');
  return JSON.parse(text.slice(start, end + 1));
}

/** LLM role #1: understand / decompose. Output is schema-validated before any System 1 model sees it. */
export async function decompose({ question, chunks }) {
  const text = await complete({
    model: env.LLM_MODEL_FAST,
    system: SYSTEM,
    user: `Policy excerpts:\n${sourcesBlock(chunks)}\n\nUser question: ${question}`,
    maxTokens: 900,
    temperature: 0,
  });
  return parsePlan(text);
}

/** Validates the LLM's JSON against the schema and assigns stable ids. Exported for unit tests. */
export function parsePlan(text) {
  const plan = planSchema.parse(extractJson(text));
  let n = 0;
  plan.conditions.forEach((c) => { c.id = `c${++n}`; });
  plan.choices.forEach((ch, i) => {
    ch.id = `ch${i + 1}`;
    ch.options.forEach((o) => o.conditions.forEach((c) => { c.id = `${ch.id}.${n++}`; }));
  });
  return plan;
}
