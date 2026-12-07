import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { LIMITS } from '../config/limits.js';

export function notFound(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Resource not found.'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: `${first.path.join('.') || 'request'}: ${first.message}` } });
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: `PDF is larger than ${LIMITS.MAX_PDF_BYTES / 1024 / 1024} MB. Upload a smaller file.` } });
    }
    return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message: 'Upload failed. Send one PDF in the "file" field.' } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body must be valid JSON.' } });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Please try again.' } });
}
