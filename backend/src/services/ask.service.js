import { env } from '../config/env.js';
import { LIMITS } from '../config/limits.js';
import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { createTrace } from '../utils/trace.js';
import { retrieve } from './retrieval.service.js';
import { questionClassifier } from '../decision/models/questionClassifier.js';
import { evidenceScoreModel } from '../decision/models/scoreModels.js';
import { runDecisions } from '../decision/engine.js';
import { decompose as decomposeLlm } from '../llm/planner.js';
import { generateAnswer as generateAnswerLlm } from '../llm/answerer.js';
import { llmAvailable as llmAvailableDefault } from '../llm/client.js';

const TOKEN_RE = /^ast_[A-Za-z0-9_-]{20,64}$/;

/** Organization identification. The token is validated server-side on every request. */
export async function resolveAssistant(token) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) {
    throw new AppError(401, 'INVALID_TOKEN', 'This assistant link is invalid or has been replaced.');
  }
  const { rows } = await query('SELECT id, name FROM organizations WHERE assistant_token = $1', [token]);
  if (!rows[0]) throw new AppError(401, 'INVALID_TOKEN', 'This assistant link is invalid or has been replaced.');
  return rows[0];
}

/** `deps` lets tests inject a stubbed LLM; production uses the real implementations. */
export async function ask({ token, question }, deps = {}) {
  const decompose = deps.decompose ?? decomposeLlm;
  const generateAnswer = deps.generateAnswer ?? generateAnswerLlm;
  const llmAvailable = deps.llmAvailable ?? llmAvailableDefault;
  const org = await resolveAssistant(token);

  const q = typeof question === 'string' ? question.trim().replace(/\s+/g, ' ') : '';
  if (!q) throw new AppError(400, 'EMPTY_QUESTION', 'Type a question to get started.');
  if (q.length > LIMITS.MAX_QUESTION_CHARS) {
    throw new AppError(400, 'QUESTION_TOO_LONG', `Questions are limited to ${LIMITS.MAX_QUESTION_CHARS} characters.`);
  }

  const trace = createTrace();
  const outcome = { status: 'answered', questionType: null, verdict: null, llmUsed: false };

  try {
    trace.note('Organization identified', 'app', `tenant resolved from assistant token`);

    // 1) System 1: classify the question type (no LLM, ~0 ms). Used for routing.
    const cls = await trace.run('Classify question', 'system1', () => questionClassifier.run({ question: q }),
      (r) => `${r.label} (${Math.round(r.confidence * 100)}%)`);
    outcome.questionType = cls.label;

    if (cls.label === 'chitchat') {
      trace.note('Skip retrieval + LLM', 'app', 'greeting handled without any model call');
      return finish(org, q, outcome, trace, {
        answer: `Hi! I answer questions using ${org.name}'s documents. What would you like to know?`,
        references: [], decisions: null,
      });
    }

    // 2) Retrieval, strictly scoped to the tenant.
    const retrieved = await trace.run('Retrieve knowledge (PostgreSQL FTS)', 'db', () => retrieve(org.id, q),
      (r) => `${r.chunks.length} chunks from ${new Set(r.chunks.map((c) => c.document)).size} documents`);

    // 3) System 1 score: is there enough evidence to answer at all?
    const evidence = await trace.run('Score evidence', 'system1', () => evidenceScoreModel.run(retrieved),
      (r) => `score ${r.score} (threshold ${env.MIN_EVIDENCE_SCORE})`);

    if (!retrieved.chunks.length || evidence.score < env.MIN_EVIDENCE_SCORE) {
      outcome.status = 'unable';
      trace.note('Stop: insufficient evidence', 'app', 'no LLM call made, nothing invented');
      return finish(org, q, outcome, trace, {
        answer: `I couldn't find this in ${org.name}'s documents, so I won't guess. A team member can help with this one.`,
        references: [], decisions: null,
      });
    }

    // 4) Decomposition (LLM) → parallel structured decisions (System 1) → combine (app logic)
    let decisions = null;
    const wantsDecisions = cls.label === 'multi_condition';
    if (wantsDecisions && llmAvailable()) {
      try {
        const plan = await trace.run('Decompose question (extract rules + facts)', 'llm', () => decompose({ question: q, chunks: retrieved.chunks }),
          (p) => (p.needs_decisions ? `${p.conditions.length} conditions, ${p.choices.length} choice sets, ${Object.keys(p.user_facts).length} user facts` : 'no structured decisions needed'));
        outcome.llmUsed = true;
        if (plan.needs_decisions && (plan.conditions.length || plan.choices.length)) {
          decisions = await trace.run('Run decision models in parallel', 'system1', () => runDecisions(plan),
            (d) => `${d.models.length} models → verdict: ${d.combined.verdict}`);
          outcome.verdict = decisions.combined.verdict;
        }
      } catch (err) {
        trace.note('Decision path degraded', 'app', `continuing with retrieval-only answer (${err.message})`, 'error');
      }
    } else if (wantsDecisions) {
      trace.note('Decision path skipped', 'app', 'LLM not configured', 'error');
    }

    // 5) Answer generation (LLM) with graceful fallback.
    let answerText;
    if (llmAvailable()) {
      try {
        answerText = await trace.run('Generate grounded answer', 'llm', () =>
          generateAnswer({ organizationName: org.name, question: q, questionType: cls.label, chunks: retrieved.chunks, decisions }),
        (t) => `${t.length} chars`);
        outcome.llmUsed = true;
      } catch (err) {
        trace.note('Answer fallback', 'app', 'LLM failed; returning extractive answer from top passages', 'error');
      }
    }
    if (!answerText) answerText = extractiveAnswer(retrieved.chunks, decisions);

    const { text, references } = resolveCitations(answerText, retrieved.chunks);
    return finish(org, q, outcome, trace, { answer: text, references, decisions });
  } catch (err) {
    outcome.status = 'error';
    await logQuestion(org.id, q, outcome, trace.totalMs());
    throw err;
  }
}

async function finish(org, q, outcome, trace, { answer, references, decisions }) {
  const latency = trace.totalMs();
  await logQuestion(org.id, q, outcome, latency);
  return {
    answer,
    status: outcome.status,
    questionType: outcome.questionType,
    references,
    decisions: decisions && {
      verdict: decisions.combined.verdict,
      conditions: decisions.conditions.map(({ label, status, actual, operator, expected, reason }) => ({ label, status, actual, operator, expected, reason })),
      category: decisions.combined.category,
      missingFacts: decisions.combined.missingFacts,
      policySupport: decisions.policySupport?.score ?? null,
      userFacts: decisions.facts,
    },
    meta: { latencyMs: latency, llmUsed: outcome.llmUsed, ...(env.EXPOSE_TRACE ? { trace: trace.steps } : {}) },
  };
}

async function logQuestion(orgId, q, o, latency) {
  try {
    await query(
      `INSERT INTO question_logs (organization_id, question, status, question_type, verdict, llm_used, latency_ms)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [orgId, q, o.status, o.questionType, o.verdict, o.llmUsed, latency],
    );
  } catch (err) {
    console.error('usage logging failed:', err.message); // never fail the visitor because of analytics
  }
}

/** Renumbers [S3][S1] → [1][2] in order of appearance and returns only references that were actually cited. */
export function resolveCitations(text, chunks) {
  const byRef = new Map(chunks.map((c) => [c.ref, c]));
  const order = [];
  const cleaned = text.replace(/\[S(\d+)\]/g, (_m, n) => {
    const ref = `S${n}`;
    if (!byRef.has(ref)) return '';
    if (!order.includes(ref)) order.push(ref);
    return `[${order.indexOf(ref) + 1}]`;
  });
  const used = order.length ? order : chunks.slice(0, 2).map((c) => c.ref); // extractive fallback cites its passages
  return {
    text: cleaned,
    references: used.map((ref, i) => {
      const c = byRef.get(ref);
      return { id: i + 1, document: c.document, page: c.page, snippet: c.content.slice(0, 220) + (c.content.length > 220 ? '…' : '') };
    }),
  };
}

/** Used only when the LLM is unavailable. Honest, grounded, and clearly degraded. */
function extractiveAnswer(chunks, decisions) {
  const lines = [];
  if (decisions) {
    const v = decisions.combined;
    const headline = { eligible: 'Based on the policy rules, you appear to be eligible.', not_eligible: 'Based on the policy rules, you do not appear to be eligible.', undetermined: `I need more information to decide${v.missingFacts.length ? `: ${v.missingFacts.join(', ')}` : ''}.` }[v.verdict];
    if (headline) lines.push(headline);
    for (const c of decisions.conditions) lines.push(`- ${c.label}: ${c.status}`);
  }
  lines.push('Most relevant passages from the documents:');
  chunks.slice(0, 2).forEach((c) => lines.push(`${c.content.slice(0, 400)} [${c.ref}]`));
  return lines.join('\n');
}
