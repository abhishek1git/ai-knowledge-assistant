import { env } from '../config/env.js';
import { complete } from './client.js';

const SYSTEM = `You are the assistant of {ORG}. Answer ONLY from the numbered SOURCES provided.
- Cite every factual statement with its source tag like [S1] or [S2][S3].
- If the sources do not contain the answer, say you could not find it in {ORG}'s documents. Never use outside knowledge and never guess.
- If DECISIONS are provided they were computed by deterministic decision models: treat them as authoritative, do not recompute or contradict them, and explain the outcome using the cited policy text. If facts are missing, ask for exactly those facts.
- For comparison questions, compare the options point by point. For procedural questions, give numbered steps.
- Be concise (under 180 words), plain language, no preamble.`;

const TYPE_HINT = {
  comparison: 'This is a comparison question.',
  procedural: 'This is a procedural question; use numbered steps.',
  policy: 'This is a policy question; state the rule and any exceptions.',
  multi_condition: 'This is a multi-condition eligibility question.',
  direct_info: 'This is a direct information question.',
};

/** LLM role #2: turn retrieved text + structured decisions into a grounded natural-language answer. */
export async function generateAnswer({ organizationName, question, questionType, chunks, decisions }) {
  const sources = chunks.map((c) => `[${c.ref}] ${c.document}, page ${c.page}\n${c.content}`).join('\n\n');
  const decisionBlock = decisions
    ? `\n\nDECISIONS (authoritative):\n${JSON.stringify(
        {
          overall: decisions.combined.verdict,
          conditions: decisions.conditions.map((c) => ({ rule: c.label, result: c.status, user_value: c.actual ?? null, required: c.expected !== undefined ? `${c.operator} ${JSON.stringify(c.expected)}` : null })),
          category: decisions.combined.category,
          missing_facts: decisions.combined.missingFacts,
          policy_support_score: decisions.policySupport?.score ?? null,
        },
        null,
        1,
      )}`
    : '';

  return complete({
    model: env.LLM_MODEL_ANSWER,
    system: SYSTEM.replaceAll('{ORG}', organizationName),
    user: `${TYPE_HINT[questionType] || ''}\n\nSOURCES:\n${sources}${decisionBlock}\n\nQUESTION: ${question}`,
    maxTokens: 700,
    temperature: 0.1,
  });
}
