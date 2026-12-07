import path from 'node:path';
import crypto from 'node:crypto';
import { LIMITS } from '../config/limits.js';
import { query, withTransaction } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { extractPages } from './pdf.service.js';
import { chunkPages } from './chunker.js';

const toDto = (r) => ({
  id: r.id,
  name: r.original_name,
  sizeBytes: r.size_bytes,
  pageCount: r.page_count,
  chunkCount: r.chunk_count,
  status: r.status,
  createdAt: r.created_at,
});

export async function listDocuments(orgId) {
  const { rows } = await query('SELECT id, original_name, size_bytes, page_count, chunk_count, status, created_at FROM documents WHERE organization_id = $1 ORDER BY created_at DESC', [orgId]);
  return { documents: rows.map(toDto), limits: limitsDto(rows.length) };
}

export const limitsDto = (used = 0) => ({
  maxDocuments: LIMITS.MAX_DOCUMENTS_PER_ORG,
  maxPages: LIMITS.MAX_PAGES_PER_PDF,
  maxBytes: LIMITS.MAX_PDF_BYTES,
  used,
});

export async function addDocument(orgId, file) {
  if (!file) throw new AppError(400, 'NO_FILE', 'Choose a PDF to upload.');
  const name = path.basename(file.originalname || 'document.pdf');
  if (!/\.pdf$/i.test(name)) throw new AppError(422, 'INVALID_PDF', 'Only .pdf files are accepted.');

  // Fail fast before the expensive parse.
  const { rows: pre } = await query('SELECT count(*)::int AS n FROM documents WHERE organization_id = $1', [orgId]);
  if (pre[0].n >= LIMITS.MAX_DOCUMENTS_PER_ORG) throw docLimitError();

  const pages = await extractPages(file.buffer); // validates magic bytes, size, pages, text
  const chunks = chunkPages(pages);
  if (!chunks.length) throw new AppError(422, 'NO_TEXT', 'No readable text found in this PDF.');

  const docId = crypto.randomUUID();

  try {
    const doc = await withTransaction(async (c) => {
      // Lock the org row so concurrent uploads cannot exceed the document limit.
      await c.query('SELECT 1 FROM organizations WHERE id = $1 FOR UPDATE', [orgId]);
      const { rows } = await c.query('SELECT count(*)::int AS n FROM documents WHERE organization_id = $1', [orgId]);
      if (rows[0].n >= LIMITS.MAX_DOCUMENTS_PER_ORG) throw docLimitError();

      const inserted = (await c.query(
        `INSERT INTO documents (id, organization_id, original_name, file_data, size_bytes, page_count, chunk_count)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id, original_name, size_bytes, page_count, chunk_count, status, created_at`,
        [docId, orgId, name, file.buffer, file.buffer.length, pages.length, chunks.length],
      )).rows[0];

      await c.query(
        `INSERT INTO chunks (organization_id, document_id, page_number, chunk_index, content)
         SELECT $1, $2, p, i, t FROM unnest($3::int[], $4::int[], $5::text[]) AS x(p, i, t)`,
        [orgId, docId, chunks.map((x) => x.page), chunks.map((x) => x.index), chunks.map((x) => x.content)],
      );
      return inserted;
    });
    return toDto(doc);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(500, 'PROCESSING_FAILED', 'We could not save this document. Please try again.');
  }
}

export async function deleteDocument(orgId, docId) {
  const { rowCount } = await query('DELETE FROM documents WHERE id = $1 AND organization_id = $2', [docId, orgId]);
  if (!rowCount) throw new AppError(404, 'NOT_FOUND', 'Document not found.');
}

/** Authenticated, tenant-scoped file access. Files are never served statically. */
export async function getDocumentFile(orgId, docId) {
  const { rows } = await query('SELECT original_name, file_data FROM documents WHERE id = $1 AND organization_id = $2', [docId, orgId]);
  if (!rows[0]?.file_data) throw new AppError(404, 'NOT_FOUND', 'Document not found.');
  return { name: rows[0].original_name, data: rows[0].file_data };
}

function docLimitError() {
  return new AppError(409, 'DOCUMENT_LIMIT', `Document limit reached (${LIMITS.MAX_DOCUMENTS_PER_ORG}). Delete a document before uploading another.`);
}
