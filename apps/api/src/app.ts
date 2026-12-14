import express, { type Express, type Router } from 'express';
import { API_BASE_PATH, JSON_BODY_LIMIT_BYTES, type HealthLive, type HealthReady } from '@lovaura/contracts';
import { WEBHOOK_PATHS, webhookBodyParser, type Auth } from './auth/index.js';
import { READY_PROBE_TIMEOUT_MS, withTimeout } from './db/sequelize.js';
import { errorHandler, notFoundHandler } from './http/error-handler.js';
import { AppError } from './http/errors.js';
import { createLogger, type Logger } from './http/logger.js';
import { requestContext } from './http/request-context.js';
import { sendData } from './http/respond.js';

export type AppDeps = {
  /** Resolves when the database answers. Used only by readiness, never by liveness. */
  checkDatabase: () => Promise<void>;
  readyTimeoutMs?: number;
  logger?: Logger;
  /** Log redacted error detail for unexpected errors (development with LOG_LEVEL=debug only). */
  verboseErrors?: boolean;
  /** Number of reverse proxies in front of the API (NGINX in production), for req.ip. */
  trustProxyHops?: number;
  /** Owner sign-in, sessions and CSRF (P06-P08). Without it, only health and test routes exist. */
  auth?: Auth;
  /** Extra /api/v1 routes (after session and CSRF). Feature routers plug in here; tests use it for probe routes. */
  routes?: (router: Router) => void;
};

export function createApp(deps: AppDeps): Express {
  const logger = deps.logger ?? createLogger();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.trustProxyHops ?? 0);

  app.use(requestContext(logger));

  // Signed provider traffic: one exact path, raw body, no session and no CSRF. Intake arrives in P42.
  app.post(`${API_BASE_PATH}${WEBHOOK_PATHS.razorpay}`, webhookBodyParser, () => {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Webhook intake is not enabled yet.');
  });

  app.use(express.json({ limit: JSON_BODY_LIMIT_BYTES, type: ['application/json', 'application/*+json'] }));

  // Health stays independent of sessions (and so of the session store) on purpose.
  const health = express.Router();

  // Liveness: the process is up. It must never depend on the database or other services.
  health.get('/health/live', (_req, res) => {
    const data: HealthLive['data'] = { status: 'ok', service: 'api' };
    sendData(res, data);
  });

  // Readiness: the API can serve traffic. Bounded, so a hung database yields a fast 503.
  health.get('/health/ready', async (_req, res) => {
    const ok = await withTimeout(deps.checkDatabase(), deps.readyTimeoutMs ?? READY_PROBE_TIMEOUT_MS).then(
      () => true,
      () => false,
    );
    if (!ok) throw new AppError(503, 'NOT_READY', 'The service is not ready.');
    const data: HealthReady['data'] = { status: 'ready', checks: { database: 'ok' } };
    sendData(res, data);
  });

  app.use(API_BASE_PATH, health);

  const v1 = express.Router();
  if (deps.auth) {
    v1.use(...deps.auth.middleware);
    v1.use(deps.auth.router);
  }
  deps.routes?.(v1);
  app.use(API_BASE_PATH, v1);
  app.use(notFoundHandler);
  app.use(errorHandler(logger, { verbose: deps.verboseErrors ?? false }));
  return app;
}
