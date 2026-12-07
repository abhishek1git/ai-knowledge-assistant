import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  APP_PUBLIC_URL: z.string().url().default('http://localhost:5173').transform((v) => v.replace(/\/+$/, '')),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_SSL: z.string().default('false').transform((v) => v === 'true'),
  ANTHROPIC_API_KEY: z.string().optional().transform((v) => v || undefined),
  LLM_MODEL_FAST: z.string().default('claude-haiku-5-5'),
  LLM_MODEL_ANSWER: z.string().default('claude-sonnet-5-5'),
  MIN_EVIDENCE_SCORE: z.coerce.number().min(0).max(1).default(0.45),
  EXPOSE_TRACE: z.string().default('true').transform((v) => v === 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
