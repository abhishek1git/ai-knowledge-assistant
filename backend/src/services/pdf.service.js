import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { AppError } from '../utils/errors.js';
import { LIMITS } from '../config/limits.js';

const PDF_MAGIC = Buffer.from('%PDF-');

/** Validates the upload and returns per-page text. Throws AppError with meaningful messages. */
export async function extractPages(buffer) {
  if (!buffer?.length || !buffer.subarray(0, 1024).includes(PDF_MAGIC)) {
    throw new AppError(422, 'INVALID_PDF', 'This file is not a valid PDF. Upload a .pdf document.');
  }
  if (buffer.length > LIMITS.MAX_PDF_BYTES) {
    throw new AppError(413, 'FILE_TOO_LARGE', `PDF is larger than ${LIMITS.MAX_PDF_BYTES / 1024 / 1024} MB. Upload a smaller file.`);
  }

  let doc;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    }).promise;
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new AppError(422, 'INVALID_PDF', 'This PDF is password-protected. Remove the password and upload it again.');
    }
    throw new AppError(422, 'INVALID_PDF', 'This PDF is corrupted or unreadable. Re-export it and try again.');
  }

  try {
    if (doc.numPages > LIMITS.MAX_PAGES_PER_PDF) {
      throw new AppError(422, 'TOO_MANY_PAGES', `PDF has ${doc.numPages} pages. The limit is ${LIMITS.MAX_PAGES_PER_PDF} pages per document.`);
    }
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = '';
      for (const item of content.items) text += item.str + (item.hasEOL ? '\n' : ' ');
      text = text.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      pages.push({ page: n, text });
    }
    if (!pages.some((p) => p.text.length > 20)) {
      throw new AppError(422, 'NO_TEXT', 'No readable text found. Scanned/image-only PDFs are not supported in this version.');
    }
    return pages;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(500, 'PROCESSING_FAILED', 'We could not process this PDF. Try re-exporting it.');
  } finally {
    await doc.destroy().catch(() => {});
  }
}
