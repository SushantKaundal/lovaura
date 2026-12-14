import express, { type RequestHandler, type Router } from 'express';
import type { Sequelize } from 'sequelize';
import type { Logger } from '../http/logger.js';
import { createChallengeService, type ChallengeService } from './challenges.js';
import { systemClock, type Clock } from './clock.js';
import type { Mailer } from './mail.js';
import { AUTH_RATE_RULES, createRateLimiter, type RateLimiter } from './rate-limit.js';
import { authRouter } from './routes.js';
import { createSessionMiddleware, csrfProtection, enforceSessionLifetime } from './session.js';
import { PgSessionStore } from './session-store.js';

export { requireOwner } from './session.js';

export type AuthOptions = {
  sequelize: Sequelize;
  mailer: Mailer;
  logger: Logger;
  sessionSecret: string;
  otpHmacSecret: string;
  secureCookies: boolean;
  allowedOrigins: readonly string[];
  clock?: Clock;
  rules?: Partial<typeof AUTH_RATE_RULES>;
};

export type Auth = {
  /** Session + lifetime + CSRF, applied to every /api/v1 route after health and webhooks. */
  middleware: RequestHandler[];
  router: Router;
  store: PgSessionStore;
  challenges: ChallengeService;
  limiter: RateLimiter;
  /** Deletes expired sessions, old challenges and finished rate windows. */
  prune(): Promise<void>;
};

export function createAuth(options: AuthOptions): Auth {
  const clock = options.clock ?? systemClock;
  const store = new PgSessionStore({ sequelize: options.sequelize, clock });
  const challenges = createChallengeService({ sequelize: options.sequelize, hmacSecret: options.otpHmacSecret, clock });
  const limiter = createRateLimiter({ sequelize: options.sequelize, keySecret: options.otpHmacSecret, clock });
  const rules = { ...AUTH_RATE_RULES, ...options.rules };

  return {
    middleware: [
      createSessionMiddleware({ store, secret: options.sessionSecret, secure: options.secureCookies }),
      enforceSessionLifetime(clock),
      csrfProtection(options.allowedOrigins),
    ],
    router: authRouter({
      sequelize: options.sequelize,
      challenges,
      limiter,
      mailer: options.mailer,
      clock,
      logger: options.logger,
      secureCookies: options.secureCookies,
      rules,
    }),
    store,
    challenges,
    limiter,
    async prune() {
      await store.prune();
      await challenges.prune();
      await limiter.prune();
    },
  };
}

/** Exact path for signed provider callbacks (Razorpay, P42): raw body, no session, no CSRF. */
export const WEBHOOK_PATHS = { razorpay: '/webhooks/razorpay' } as const;
export const webhookBodyParser = express.raw({ type: '*/*', limit: '64kb' });
