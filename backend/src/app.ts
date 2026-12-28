import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { MatchRepository } from './repositories/matchRepository.js';
import { createCatalogRouter } from './routes/catalogRoutes.js';
import { createMatchRouter } from './routes/matchRoutes.js';
import { createToolRouter } from './routes/toolRoutes.js';

export function createApp(repository: MatchRepository) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'era-da-inovacao-companion-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/catalog', createCatalogRouter());
  app.use('/api/matches', createMatchRouter(repository));
  app.use('/api/tools', createToolRouter());

  app.use((_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Erro interno no servidor.' });
  });

  return app;
}
