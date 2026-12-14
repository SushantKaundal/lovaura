import express, { type Express } from 'express';
import { API_BASE_PATH, type HealthLive } from '@lovaura/contracts';

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  const v1 = express.Router();

  // Liveness: the process is up. It must never depend on the database or other services.
  v1.get('/health/live', (_req, res) => {
    const body: HealthLive = { data: { status: 'ok', service: 'api' } };
    res.status(200).json(body);
  });

  app.use(API_BASE_PATH, v1);
  return app;
}
