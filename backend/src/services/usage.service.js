import { query } from '../db/pool.js';

export async function getUsage(orgId) {
  const [totals, byType, recent, kb] = await Promise.all([
    query(
      `SELECT count(*)::int AS asked,
              count(*) FILTER (WHERE status = 'answered')::int AS answered,
              count(*) FILTER (WHERE status = 'unable')::int AS unable,
              count(*) FILTER (WHERE status = 'error')::int AS errors,
              count(*) FILTER (WHERE llm_used)::int AS llm_calls,
              count(*) FILTER (WHERE verdict IS NOT NULL)::int AS decisions_run,
              coalesce(round(avg(latency_ms)), 0)::int AS avg_latency_ms
         FROM question_logs WHERE organization_id = $1`, [orgId]),
    query(`SELECT coalesce(question_type, 'unknown') AS type, count(*)::int AS n FROM question_logs WHERE organization_id = $1 GROUP BY 1 ORDER BY 2 DESC`, [orgId]),
    query(`SELECT question, status, question_type, verdict, created_at FROM question_logs WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 10`, [orgId]),
    query(`SELECT count(*)::int AS documents, coalesce(sum(chunk_count), 0)::int AS chunks FROM documents WHERE organization_id = $1`, [orgId]),
  ]);
  const t = totals.rows[0];
  return {
    totals: { asked: t.asked, answered: t.answered, unableToAnswer: t.unable, errors: t.errors, needsHumanReview: t.unable },
    pipeline: { llmCalls: t.llm_calls, structuredDecisionsRun: t.decisions_run, avgLatencyMs: t.avg_latency_ms },
    byType: byType.rows,
    recent: recent.rows.map((r) => ({ question: r.question, status: r.status, type: r.question_type, verdict: r.verdict, at: r.created_at })),
    knowledgeBase: kb.rows[0],
  };
}
