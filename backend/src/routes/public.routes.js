import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../utils/errors.js';
import { ask, resolveAssistant } from '../services/ask.service.js';

const router = Router();

const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.token || req.headers['x-assistant-token'] || '').slice(0, 16)}`,
  message: { error: { code: 'RATE_LIMITED', message: 'You are asking too quickly. Wait a moment and try again.' } },
});

// Public, token-authenticated. Never returns anything except the organization display name.
router.get('/public/assistant/:token', asyncHandler(async (req, res) => {
  const org = await resolveAssistant(req.params.token);
  res.json({ organizationName: org.name });
}));

const askSchema = z.object({ token: z.string().optional(), question: z.any() });

// POST /api/ask  { token, question }   (token may also be sent as X-Assistant-Token)
router.post('/ask', askLimiter, asyncHandler(async (req, res) => {
  const body = askSchema.parse(req.body ?? {});
  const token = body.token ?? req.headers['x-assistant-token'];
  res.json(await ask({ token, question: body.question }));
}));

export default router;
