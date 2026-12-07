import { LIMITS } from '../config/limits.js';

/**
 * Page-preserving chunker. Chunks never span pages, so every chunk maps to exactly one
 * citation ("File.pdf, Page 4"). Lines are packed up to ~CHUNK_TARGET_CHARS with a small
 * line overlap so rules split across a boundary stay retrievable.
 */
export function chunkPages(pages, { target = LIMITS.CHUNK_TARGET_CHARS, overlap = LIMITS.CHUNK_OVERLAP_LINES } = {}) {
  const chunks = [];
  let index = 0;
  for (const { page, text } of pages) {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    let buf = [];
    let len = 0;
    const flush = () => {
      if (!buf.length) return;
      chunks.push({ page, index: index++, content: buf.join('\n') });
    };
    for (const line of lines) {
      if (len + line.length > target && buf.length) {
        flush();
        buf = buf.slice(-overlap);
        len = buf.reduce((n, l) => n + l.length + 1, 0);
      }
      buf.push(line);
      len += line.length + 1;
    }
    flush();
  }
  return chunks;
}
