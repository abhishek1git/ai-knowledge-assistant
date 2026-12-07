// Runs sample-data/questions.json through the real pipeline and checks expectations.
// Usage: npm run eval            (uses ANTHROPIC_API_KEY if set; otherwise runs in degraded mode)
import { pool } from '../src/db/pool.js';
import { ask } from '../src/services/ask.service.js';
import { llmAvailable } from '../src/llm/client.js';
import { seedOrganizations } from './seed.js';
import { loadQuestions } from './sampleData.js';

const orgs = await seedOrganizations();
console.log(`LLM: ${llmAvailable() ? 'enabled' : 'DISABLED (decision + generation checks that need the LLM are reported as SKIP)'}\n`);

let pass = 0, fail = 0, skip = 0;
for (const q of loadQuestions()) {
  const res = await ask({ token: orgs[q.org].assistantToken, question: q.question });
  const problems = [];
  const e = q.expect;
  if (res.status !== e.status) problems.push(`status ${res.status} ≠ ${e.status}`);
  if (e.sourceDoc && !res.references.some((r) => r.document === e.sourceDoc && (!e.page || r.page === e.page))) problems.push(`missing reference ${e.sourceDoc}${e.page ? ` p${e.page}` : ''}`);
  const needsLlm = Boolean(e.verdict || e.mustContain);
  if (needsLlm && !llmAvailable()) {
    skip++;
    console.log(`SKIP  #${q.id} [${q.category}] ${problems.length ? '(retrieval check failed: ' + problems.join('; ') + ')' : '(retrieval ok)'}`);
    continue;
  }
  if (e.mustContain) for (const t of e.mustContain) if (!res.answer.includes(t)) problems.push(`answer lacks "${t}"`);
  if (e.verdict && res.decisions?.verdict !== e.verdict) problems.push(`verdict ${res.decisions?.verdict} ≠ ${e.verdict}`);
  if (e.tier && !res.decisions?.category?.some((c) => c.selected === e.tier)) problems.push(`tier ≠ ${e.tier}`);
  if (problems.length) { fail++; console.log(`FAIL  #${q.id} [${q.category}] ${problems.join('; ')}`); }
  else { pass++; console.log(`PASS  #${q.id} [${q.category}] ${res.status} · ${res.questionType} · ${res.meta.latencyMs}ms`); }
}
console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped`);
await pool.end();
process.exit(fail ? 1 : 0);
