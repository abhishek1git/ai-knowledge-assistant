import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../utils/errors.js';
import * as auth from '../services/auth.service.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in a few minutes.' } } });

const email = z.string().trim().email('enter a valid email address').max(200);
const registerSchema = z.object({
  organizationName: z.string().trim().min(2, 'must be at least 2 characters').max(100),
  email,
  password: z.string().min(8, 'must be at least 8 characters').max(128),
});
const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

router.post('/register', limiter, asyncHandler(async (req, res) => {
  res.status(201).json(await auth.register(registerSchema.parse(req.body)));
}));

router.post('/login', limiter, asyncHandler(async (req, res) => {
  res.json(await auth.login(loginSchema.parse(req.body)));
}));

router.get('/me', requireAdmin, (req, res) => {
  const { id, email: e, organization_id, organization_name } = req.admin;
  res.json({ user: { id, email: e }, organization: { id: organization_id, name: organization_name } });
});

export default router;
