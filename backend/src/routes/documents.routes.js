import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../utils/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import { LIMITS } from '../config/limits.js';
import * as docs from '../services/documents.service.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: LIMITS.MAX_PDF_BYTES, files: 1 } });

router.use(requireAdmin);

router.get('/', asyncHandler(async (req, res) => res.json(await docs.listDocuments(req.admin.organization_id))));

router.post('/', upload.single('file'), asyncHandler(async (req, res) => {
  res.status(201).json({ document: await docs.addDocument(req.admin.organization_id, req.file) });
}));

router.get('/:id/file', asyncHandler(async (req, res) => {
  const f = await docs.getDocumentFile(req.admin.organization_id, req.params.id);
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(f.data);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  await docs.deleteDocument(req.admin.organization_id, req.params.id);
  res.status(204).end();
}));

export default router;
