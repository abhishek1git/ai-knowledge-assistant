import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import documentRoutes from './routes/documents.routes.js';
import assistantRoutes from './routes/assistant.routes.js';
import publicRoutes from './routes/public.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(express.json({ limit: '20kb' }));

  // Public assistant API: any origin may call it (it is embedded on third-party sites), authenticated by assistant token only.
  const openCors = cors({ origin: '*', methods: ['GET', 'POST'], allowedHeaders: ['Content-Type', 'X-Assistant-Token'] });
  app.use('/api/ask', openCors);
  app.use('/api/public', openCors);

  // Administrative API: restricted to the dashboard origin.
  const adminCors = cors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/+$/, '')), credentials: false });
  app.use('/api/auth', adminCors);
  app.use('/api/documents', adminCors);
  app.use('/api/admin', adminCors);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/admin', assistantRoutes);
  app.use('/api', publicRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
