import test from 'node:test';
import assert from 'node:assert/strict';
import { questionClassifier } from '../src/decision/models/questionClassifier.js';
import { evaluateCondition } from '../src/decision/models/booleanRuleModel.js';
import { runDecisions } from '../src/decision/engine.js';
import { chunkPages } from '../src/services/chunker.js';
import { resolveCitations } from '../src/services/ask.service.js';
import { parsePlan } from '../src/llm/planner.js';

const classify = (question) => questionClassifier.run({ question });

test('classifier routes the six question types', async () => {
  assert.equal((await classify('What is the application fee?')).label, 'direct_info');
  assert.equal((await classify('How do I request annual leave?')).label, 'procedural');
  assert.equal((await classify('Compare domestic and international meal allowance')).label, 'comparison');
  assert.equal((await classify("I'm in my 3rd year with a 3.6 GPA. Am I eligible for the merit scholarship?")).label, 'multi_condition');
  assert.equal((await classify('Hello!')).label, 'chitchat');
  assert.equal((await classify('What is the refund policy for deposits?')).label, 'policy');
});

test('boolean model is tri-state and never guesses missing facts', () => {
  const c = { id: 'c1', label: 'GPA ≥ 3.5', field: 'GPA', operator: '>=', value: 3.5 };
  assert.equal(evaluateCondition(c, { gpa: 3.6 }).status, 'pass');
  assert.equal(evaluateCondition(c, { gpa: 3.4 }).status, 'fail');
  assert.equal(evaluateCondition(c, {}).status, 'unknown');
  assert.equal(evaluateCondition(c, { gpa: 'high' }).status, 'unknown');
  assert.equal(evaluateCondition({ ...c, operator: 'in', value: ['US', 'Canada'], field: 'country' }, { country: 'canada' }).status, 'pass');
});

const plan = (facts) => ({
  user_facts: facts,
  conditions: [
    { id: 'c1', label: 'Year 2 or higher', field: 'year', operator: '>=', value: 2 },
    { id: 'c2', label: 'GPA at least 3.5', field: 'gpa', operator: '>=', value: 3.5 },
    { id: 'c3', label: 'Full-time (12+ credits)', field: 'credits', operator: '>=', value: 12 },
    { id: 'c4', label: 'Sports award covers < 50% tuition', field: 'sports_award_percent', operator: '<', value: 50 },
  ],
  choices: [{
    id: 'ch1', label: 'Merit tier',
    options: [
      { name: 'Gold', conditions: [{ field: 'gpa', operator: '>=', value: 3.9 }] },
      { name: 'Silver', conditions: [{ field: 'gpa', operator: '>=', value: 3.7 }] },
      { name: 'Bronze', conditions: [{ field: 'gpa', operator: '>=', value: 3.5 }] },
    ],
  }],
});

test('engine: eligible + tier choice + score', async () => {
  const r = await runDecisions(plan({ year: 3, gpa: 3.6, credits: 15, sports_award_percent: 30 }));
  assert.equal(r.combined.verdict, 'eligible');
  assert.equal(r.combined.category[0].selected, 'Bronze');
  assert.equal(r.policySupport.score, 1);
  assert.equal(r.models.filter((m) => m.type === 'boolean').length, 4); // independent decisions executed
});

test('engine: one failing condition → not eligible', async () => {
  const r = await runDecisions(plan({ year: 2, gpa: 3.8, credits: 14, sports_award_percent: '60%' }));
  assert.equal(r.combined.verdict, 'not_eligible');
  assert.deepEqual(r.combined.failed, ['Sports award covers < 50% tuition']);
  assert.equal(r.combined.category[0].selected, 'Silver');
});

test('engine: missing facts → undetermined, lists what to ask', async () => {
  const r = await runDecisions(plan({ gpa: 3.9 }));
  assert.equal(r.combined.verdict, 'undetermined');
  assert.deepEqual(r.combined.missingFacts.sort(), ['credits', 'sports_award_percent', 'year']);
  assert.ok(r.policySupport.score > 0 && r.policySupport.score < 1);
});

test('engine: a crashing model is isolated and treated as unknown', async () => {
  const bad = plan({ year: 3, gpa: 3.6, credits: 15, sports_award_percent: 30 });
  bad.conditions[0].value = { toString() { throw new Error('boom'); } };
  bad.conditions[0].operator = 'in'; // forces the array path with a non-array
  const r = await runDecisions(bad);
  assert.notEqual(r.combined.verdict, 'eligible'); // never silently passes
});

test('chunker keeps page numbers and never spans pages', () => {
  const pages = [{ page: 1, text: 'a\nb' }, { page: 2, text: Array.from({ length: 80 }, (_, i) => `line number ${i} with some words`).join('\n') }];
  const chunks = chunkPages(pages);
  assert.equal(chunks[0].page, 1);
  assert.ok(chunks.filter((c) => c.page === 2).length > 1);
  assert.ok(chunks.every((c) => c.content.length < 1200));
});

test('citations are renumbered in order of appearance and invalid tags are dropped', () => {
  const chunks = [1, 2, 3].map((n) => ({ ref: `S${n}`, document: `D${n}.pdf`, page: n, content: 'x' }));
  const { text, references } = resolveCitations('Fact [S3] and fact [S1][S9].', chunks);
  assert.equal(text, 'Fact [1] and fact [2].');
  assert.deepEqual(references.map((r) => `${r.document}:${r.page}`), ['D3.pdf:3', 'D1.pdf:1']);
});

test('planner output is schema-validated and given ids', () => {
  const p = parsePlan('```json\n{"needs_decisions":true,"user_facts":{"gpa":3.6},"conditions":[{"label":"GPA","field":"gpa","operator":">=","value":3.5}]}\n```');
  assert.equal(p.conditions[0].id, 'c1');
  assert.throws(() => parsePlan('{"needs_decisions":true,"conditions":[{"label":"x","field":"y","operator":"DROP TABLE","value":1}]}'));
});
