import { query } from '../db/pool.js';
import { LIMITS } from '../config/limits.js';
import { keyTerms, words, stem } from '../utils/text.js';

/**
 * Keyword retrieval with PostgreSQL full-text search (GIN index, ts_rank_cd).
 * EVERY query is filtered by organization_id: this is the tenant-isolation boundary for retrieval.
 *
 * Returns chunks plus the statistics the System 1 evidence-score model needs
 * (how much of the question's vocabulary appears in the best chunks, weighted by term rarity).
 */
export async function retrieve(orgId, question, k = LIMITS.RETRIEVAL_TOP_K) {
  const terms = keyTerms(question);
  if (!terms.length) return { chunks: [], terms: [], weightedCoverage: 0, topRank: 0 };

  // Words are already restricted to [a-z0-9'-]; strip anything else so to_tsquery cannot be injected.
  const tsTerms = terms.map((t) => t.word.replace(/[^a-z0-9]/g, '')).filter(Boolean);
  const tsquery = tsTerms.join(' | ');

  const { rows } = await query(
    `SELECT c.id, c.page_number, c.chunk_index, c.content, d.id AS document_id, d.original_name AS document,
            ts_rank_cd(c.tsv, q, 32) AS rank
       FROM chunks c
       JOIN documents d ON d.id = c.document_id AND d.organization_id = c.organization_id
       , to_tsquery('english', $2) q
      WHERE c.organization_id = $1 AND c.tsv @@ q
      ORDER BY rank DESC, c.id
      LIMIT $3`,
    [orgId, tsquery, k],
  );

  // Document frequency of each term inside THIS tenant's corpus (rare terms matter more).
  const filters = tsTerms.map((_, i) => `count(*) FILTER (WHERE tsv @@ to_tsquery('english', $${i + 2})) AS df${i}`).join(', ');
  const stats = (await query(`SELECT count(*)::int AS n, ${filters} FROM chunks WHERE organization_id = $1`, [orgId, ...tsTerms])).rows[0];
  const N = Math.max(1, stats.n);

  const top = rows.slice(0, 3);
  const topStems = new Set(top.flatMap((r) => words(r.content).map(stem)));
  let num = 0;
  let den = 0;
  tsTerms.forEach((_, i) => {
    const df = Number(stats[`df${i}`]);
    const weight = Math.log(1 + N / (1 + df)); // unseen terms get the highest weight → absence counts against coverage
    den += weight;
    if (topStems.has(terms[i].stem)) num += weight;
  });

  return {
    terms: terms.map((t) => t.word),
    weightedCoverage: den ? num / den : 0,
    topRank: rows[0] ? Number(rows[0].rank) : 0,
    chunks: rows.map((r, i) => ({
      ref: `S${i + 1}`,
      chunkId: Number(r.id),
      documentId: r.document_id,
      document: r.document,
      page: r.page_number,
      content: r.content,
      rank: Number(Number(r.rank).toFixed(4)),
    })),
  };
}
