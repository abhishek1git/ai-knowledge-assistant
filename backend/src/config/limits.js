// Mandatory limits from the assignment. Single source of truth.
export const LIMITS = Object.freeze({
  MAX_DOCUMENTS_PER_ORG: 10,
  MAX_PAGES_PER_PDF: 20,
  MAX_PDF_BYTES: 10 * 1024 * 1024,
  MAX_QUESTION_CHARS: 500,
  CHUNK_TARGET_CHARS: 900,
  CHUNK_OVERLAP_LINES: 2,
  RETRIEVAL_TOP_K: 6,
});
