import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pool, query } from '../src/db/pool.js';
import { migrate } from '../src/db/migrate.js';
import { ask } from '../src/services/ask.service.js';
import { loadSampleOrgs } from '../scripts/sampleData.js';
import { startServer, api as makeApi, pdfBuffer, uploadForm } from './helpers.js';

let server, call;
const created = [];
const run = Date.now();
const A = { name: 'Isolation Org A', email: `a-${run}@test.local`, password: 'Passw0rd!123' };
const B = { name: 'Isolation Org B', email: `b-${run}@test.local`, password: 'Passw0rd!123' };
let a, b; // { jwt, orgId, token, docs }

const sample = (key) => {
  const o = loadSampleOrgs().find((x) => x.key === key);
  return fs.readdirSync(o.pdfPath).filter((f) => f.endsWith('.pdf')).sort().map((f) => ({ name: f, buf: fs.readFileSync(path.join(o.pdfPath, f)) }));
};

async function setup(account, sampleKey) {
  const reg = await call('POST', '/api/auth/register', { json: { organizationName: account.name, email: account.email, password: account.password } });
  assert.equal(reg.status, 201);
  const jwt = reg.body.token;
  created.push(reg.body.organization.id);
  const docs = [];
  for (const f of sample(sampleKey)) {
    const up = await call('POST', '/api/documents', { token: jwt, form: uploadForm(f.buf, f.name) });
    assert.equal(up.status, 201, JSON.stringify(up.body));
    docs.push(up.body.document);
  }
  const asst = await call('GET', '/api/admin/assistant', { token: jwt });
  return { jwt, orgId: reg.body.organization.id, token: asst.body.token, docs, assistant: asst.body };
}

before(async () => {
  await migrate();
  server = await startServer();
  call = makeApi(server.base);
  a = await setup(A, 'northfield'); // Org A = university scholarships
  b = await setup(B, 'meridian');   // Org B = HR / expenses
});

after(async () => {
  for (const id of created) { await query('DELETE FROM organizations WHERE id = $1', [id]); }
  await server.close();
  await pool.end();
});

test('registration validates input and rejects duplicate emails', async () => {
  assert.equal((await call('POST', '/api/auth/register', { json: { organizationName: 'X', email: 'nope', password: '1' } })).status, 400);
  const dup = await call('POST', '/api/auth/register', { json: { organizationName: 'Dup Org', email: A.email, password: A.password } });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'EMAIL_TAKEN');
});

test('login works, wrong password fails', async () => {
  assert.equal((await call('POST', '/api/auth/login', { json: { email: A.email, password: A.password } })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', { json: { email: A.email, password: 'wrong-password' } })).status, 401);
});

test('admin APIs require authentication', async () => {
  for (const p of ['/api/documents', '/api/admin/assistant', '/api/admin/usage', '/api/auth/me']) {
    assert.equal((await call('GET', p)).status, 401, p);
  }
});

test('upload limits: invalid PDF, wrong extension, >20 pages, >10 MB', async () => {
  const notPdf = await call('POST', '/api/documents', { token: a.jwt, form: uploadForm(Buffer.from('just text, not a pdf'), 'fake.pdf') });
  assert.equal(notPdf.status, 422); assert.equal(notPdf.body.error.code, 'INVALID_PDF');

  const wrongExt = await call('POST', '/api/documents', { token: a.jwt, form: uploadForm(await pdfBuffer(), 'notes.txt') });
  assert.equal(wrongExt.status, 422);

  const many = await call('POST', '/api/documents', { token: a.jwt, form: uploadForm(await pdfBuffer(Array.from({ length: 21 }, (_, i) => `page ${i + 1} text content`)), 'long.pdf') });
  assert.equal(many.status, 422); assert.equal(many.body.error.code, 'TOO_MANY_PAGES');

  const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(10 * 1024 * 1024 + 10)]);
  const tooBig = await call('POST', '/api/documents', { token: a.jwt, form: uploadForm(big, 'big.pdf') });
  assert.equal(tooBig.status, 413); assert.equal(tooBig.body.error.code, 'FILE_TOO_LARGE');
});

test('document limit: max 10 per organization, delete frees a slot', async () => {
  const C = { name: 'Limit Org', email: `c-${run}@test.local`, password: 'Passw0rd!123' };
  const reg = await call('POST', '/api/auth/register', { json: { organizationName: C.name, email: C.email, password: C.password } });
  created.push(reg.body.organization.id);
  const jwt = reg.body.token;
  const ids = [];
  for (let i = 0; i < 10; i++) {
    const r = await call('POST', '/api/documents', { token: jwt, form: uploadForm(await pdfBuffer([`document number ${i} about topic ${i}`]), `d${i}.pdf`) });
    assert.equal(r.status, 201); ids.push(r.body.document.id);
  }
  const eleventh = await call('POST', '/api/documents', { token: jwt, form: uploadForm(await pdfBuffer(['one too many documents here']), 'd11.pdf') });
  assert.equal(eleventh.status, 409); assert.equal(eleventh.body.error.code, 'DOCUMENT_LIMIT');
  assert.equal((await call('DELETE', `/api/documents/${ids[0]}`, { token: jwt })).status, 204);
  assert.equal((await call('POST', '/api/documents', { token: jwt, form: uploadForm(await pdfBuffer(['replacement document text']), 'new.pdf') })).status, 201);
});

// ---------------------------------------------------------------- tenant isolation
test('ISOLATION: assistant token is rejected by every admin API', async () => {
  for (const p of ['/api/documents', '/api/admin/assistant', '/api/admin/usage', '/api/auth/me']) {
    const r = await call('GET', p, { token: a.token });
    assert.equal(r.status, 401, `${p} must reject an assistant token`);
  }
});

test("ISOLATION: org B's admin cannot list, download or delete org A's documents", async () => {
  const listB = await call('GET', '/api/documents', { token: b.jwt });
  assert.ok(listB.body.documents.every((d) => !a.docs.some((x) => x.id === d.id)));
  const target = a.docs[0].id;
  assert.equal((await call('GET', `/api/documents/${target}/file`, { token: b.jwt })).status, 404);
  assert.equal((await call('DELETE', `/api/documents/${target}`, { token: b.jwt })).status, 404);
  assert.equal((await call('GET', `/api/documents/${target}/file`, { token: a.jwt })).status, 200); // owner still can
});

test('ISOLATION: PDFs are not exposed on any public path', async () => {
  for (const p of [`/storage/${a.orgId}`, `/uploads/${a.docs[0].id}.pdf`, `/api/documents/${a.docs[0].id}/file`]) {
    const r = await call('GET', p);
    assert.ok([401, 404].includes(r.status), p);
  }
});

test("ISOLATION: org B's assistant never answers from org A's knowledge base", async () => {
  // Same question, two tenants. A answers from its docs, B has nothing about it.
  const onA = await ask({ token: a.token, question: 'What is the application fee?' });
  assert.equal(onA.status, 'answered');
  assert.ok(onA.references.every((r) => ['Admissions_Guide.pdf', 'Scholarship_Rules.pdf', 'Student_Handbook.pdf'].includes(r.document)));
  assert.match(onA.references.map((r) => r.snippet).join(' '), /\$75/);

  const onB = await ask({ token: b.token, question: 'What is the application fee?' });
  assert.equal(onB.status, 'unable');
  assert.deepEqual(onB.references, []);

  const meritOnB = await ask({ token: b.token, question: 'Am I eligible for the Merit Scholarship with a 3.8 GPA?' });
  assert.equal(meritOnB.status, 'unable');
  const mealOnA = await ask({ token: a.token, question: 'What is the meal allowance for international travel?' });
  assert.equal(mealOnA.status, 'unable');
});

test('ISOLATION: every retrieved chunk belongs to the calling tenant (DB level)', async () => {
  const { retrieve } = await import('../src/services/retrieval.service.js');
  const r = await retrieve(b.orgId, 'scholarship GPA tuition application fee leave expenses');
  const owners = (await query('SELECT DISTINCT organization_id FROM documents WHERE id = ANY($1)', [[...new Set(r.chunks.map((c) => c.documentId))]])).rows;
  assert.ok(owners.every((o) => o.organization_id === b.orgId));
});

test('ISOLATION: the database rejects a chunk pointing at another tenant\'s document', async () => {
  await assert.rejects(
    query(`INSERT INTO chunks (organization_id, document_id, page_number, chunk_index, content) VALUES ($1, $2, 1, 0, 'x')`, [b.orgId, a.docs[0].id]),
    /violates foreign key/,
  );
});

// ---------------------------------------------------------------- assistant token + /api/ask
test('POST /api/ask validates token and question', async () => {
  assert.equal((await call('POST', '/api/ask', { json: { token: 'ast_doesnotexistdoesnotexist1', question: 'hi there' } })).status, 401);
  assert.equal((await call('POST', '/api/ask', { json: { token: 'garbage', question: 'hi' } })).status, 401);
  assert.equal((await call('POST', '/api/ask', { json: { question: 'no token' } })).status, 401);
  const empty = await call('POST', '/api/ask', { json: { token: a.token, question: '   ' } });
  assert.equal(empty.status, 400); assert.equal(empty.body.error.code, 'EMPTY_QUESTION');
  assert.equal((await call('POST', '/api/ask', { json: { token: a.token, question: 'x'.repeat(501) } })).status, 400);
});

test('POST /api/ask works with token in header and returns references with page numbers', async () => {
  const res = await fetch(`${server.base}/api/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Assistant-Token': a.token }, body: JSON.stringify({ question: 'When is the Regular Decision application deadline?' }) });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.status, 'answered');
  assert.ok(body.references.some((r) => r.document === 'Admissions_Guide.pdf' && r.page === 1));
  assert.equal(res.headers.get('access-control-allow-origin'), '*'); // embeddable cross-origin
});

test('regenerating the token invalidates the old assistant URL immediately', async () => {
  const old = a.token;
  const regen = await call('POST', '/api/admin/assistant/regenerate', { token: a.jwt });
  assert.equal(regen.status, 200);
  assert.notEqual(regen.body.token, old);
  assert.equal((await call('POST', '/api/ask', { json: { token: old, question: 'What is the application fee?' } })).status, 401);
  assert.equal((await call('POST', '/api/ask', { json: { token: regen.body.token, question: 'What is the application fee?' } })).status, 200);
  a.token = regen.body.token;
});

test('usage counters track answered vs unable-to-answer', async () => {
  const u = await call('GET', '/api/admin/usage', { token: b.jwt });
  assert.equal(u.status, 200);
  assert.ok(u.body.totals.unableToAnswer >= 2);
  assert.equal(u.body.totals.asked, u.body.totals.answered + u.body.totals.unableToAnswer + u.body.totals.errors);
});

// ---------------------------------------------------------------- full pipeline with a stubbed LLM
const stubPlan = {
  needs_decisions: true,
  user_facts: { year: 3, gpa: 3.6, credits: 15, sports_award_percent: 30 },
  conditions: [
    { id: 'c1', label: 'Year 2 or higher', field: 'year', operator: '>=', value: 2 },
    { id: 'c2', label: 'Cumulative GPA of at least 3.5', field: 'gpa', operator: '>=', value: 3.5 },
    { id: 'c3', label: 'At least 12 credits', field: 'credits', operator: '>=', value: 12 },
    { id: 'c4', label: 'Sports award below 50% of tuition', field: 'sports_award_percent', operator: '<', value: 50 },
  ],
  choices: [{ id: 'ch1', label: 'Merit tier', options: [
    { name: 'Gold', conditions: [{ field: 'gpa', operator: '>=', value: 3.9 }] },
    { name: 'Silver', conditions: [{ field: 'gpa', operator: '>=', value: 3.7 }] },
    { name: 'Bronze', conditions: [{ field: 'gpa', operator: '>=', value: 3.5 }] } ] }],
};

test('PIPELINE: classify → retrieve → LLM decompose → parallel System 1 → combine → LLM answer', async () => {
  const seen = {};
  const deps = {
    llmAvailable: () => true,
    decompose: async ({ chunks }) => { seen.decomposeChunks = chunks; return stubPlan; },
    generateAnswer: async ({ decisions, chunks }) => { seen.decisions = decisions; return `You are eligible for the Bronze tier [S1].`; },
  };
  const res = await ask({ token: a.token, question: "I'm in my 3rd year with a 3.6 GPA, taking 15 credits and have a sports scholarship covering 30% of tuition. Am I eligible for the Merit Scholarship, and which tier?" }, deps);

  assert.equal(res.questionType, 'multi_condition');
  assert.equal(res.decisions.verdict, 'eligible');
  assert.equal(res.decisions.category[0].selected, 'Bronze');
  assert.equal(res.decisions.conditions.length, 4);
  assert.equal(seen.decisions.combined.verdict, 'eligible'); // LLM received structured results, not raw guesses
  assert.ok(seen.decomposeChunks.every((c) => /\.pdf$/.test(c.document)));
  const kinds = res.meta.trace.map((s) => s.kind);
  for (const k of ['db', 'system1', 'llm', 'app']) assert.ok(kinds.includes(k), `trace has ${k} step`);
  assert.ok(res.references.length >= 1);
});

test('PIPELINE: LLM decomposition failure degrades gracefully (no crash, grounded fallback)', async () => {
  const deps = {
    llmAvailable: () => true,
    decompose: async () => { throw new Error('bad json'); },
    generateAnswer: async () => { throw new Error('llm down'); },
  };
  const res = await ask({ token: a.token, question: 'Am I eligible for the Merit Scholarship? I am in year 3 with a 3.6 GPA.' }, deps);
  assert.equal(res.status, 'answered');
  assert.equal(res.decisions, null);
  assert.ok(res.references.length > 0);
  assert.ok(res.meta.trace.some((s) => s.status === 'error'));
});
