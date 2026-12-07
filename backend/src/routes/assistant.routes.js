import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import * as assistant from '../services/assistant.service.js';
import { getUsage } from '../services/usage.service.js';

const router = Router();
router.use(requireAdmin);

router.get('/assistant', asyncHandler(async (req, res) => res.json(await assistant.getAssistant(req.admin.organization_id))));
router.post('/assistant/regenerate', asyncHandler(async (req, res) => res.json(await assistant.regenerateAssistantToken(req.admin.organization_id))));
router.get('/usage', asyncHandler(async (req, res) => res.json(await getUsage(req.admin.organization_id))));

export default router;
