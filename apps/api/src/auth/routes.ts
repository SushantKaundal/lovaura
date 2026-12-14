import express, { type Router } from 'express';
import type { Sequelize } from 'sequelize';
import {
  RequestCodeBodySchema,
  VerifyCodeBodySchema,
  type Owner,
  type RequestCodeData,
  type VerifyCodeData,
} from '@lovaura/contracts';
import { AppError } from '../http/errors.js';
import type { Logger } from '../http/logger.js';
import { sendData, sendNoContent } from '../http/respond.js';
import { parseOrThrow } from '../http/validate.js';
import { CHALLENGE_TTL_MS, type ChallengeService } from './challenges.js';
import type { Clock } from './clock.js';
import { OwnerEmailSchema } from './email.js';
import { loginCodeEmail, type Mailer } from './mail.js';
import { AUTH_RATE_RULES, type RateLimiter, type RateRule } from './rate-limit.js';
import { newCsrfToken, promisify, requireOwner, sessionCookieName, sessionCookieOptions } from './session.js';
import { findUserById, upsertVerifiedUser } from './users.js';

export type AuthRouteDeps = {
  sequelize: Sequelize;
  challenges: ChallengeService;
  limiter: RateLimiter;
  mailer: Mailer;
  clock: Clock;
  logger: Logger;
  secureCookies: boolean;
  rules: typeof AUTH_RATE_RULES;
};

const rateLimited = (retryAfterSeconds: number) =>
  new AppError(429, 'RATE_LIMITED', 'Too many attempts. Please wait a moment and try again.', {
    headers: { 'Retry-After': String(retryAfterSeconds) },
  });

const toOwner = (u: { id: string; email: string }): Owner => ({ id: u.id, email: u.email });

export function authRouter(deps: AuthRouteDeps): Router {
  const router = express.Router();
  const { rules } = deps;

  async function limit(checks: Array<{ rule: RateRule; subject: string }>) {
    const decision = await deps.limiter.consume(checks);
    if (!decision.allowed) throw rateLimited(decision.retryAfterSeconds);
  }

  /** Starts (or reuses) an anonymous session holding a CSRF token. A fresh browser calls this first. */
  router.get('/auth/csrf', (req, res) => {
    req.session.csrfToken ??= newCsrfToken();
    sendData(res, { csrfToken: req.session.csrfToken });
  });

  router.post('/auth/request-code', async (req, res) => {
    const { email: raw } = parseOrThrow(RequestCodeBodySchema, req.body);
    const parsed = OwnerEmailSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(422, 'VALIDATION_FAILED', 'Enter a valid email address.', {
        fields: [{ path: 'email', message: 'Enter a valid email address.' }],
      });
    }
    const email = parsed.data;
    const ip = req.ip ?? 'unknown';
    await limit([
      { rule: rules.codePerEmailCooldown, subject: email },
      { rule: rules.codePerEmailHour, subject: email },
      { rule: rules.codePerIpHour, subject: ip },
    ]);

    const issued = await deps.challenges.issue(email);
    try {
      await deps.mailer.send(loginCodeEmail(email, issued.code, Math.round(CHALLENGE_TTL_MS / 60_000)));
    } catch (err) {
      deps.logger.warn('login code email failed', { requestId: req.id, errorName: (err as Error)?.name ?? 'unknown' });
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'We could not send the code right now. Please try again in a minute.', {
        headers: { 'Retry-After': String(Math.ceil(rules.codePerEmailCooldown.windowMs / 1000)) },
      });
    }
    // Same response for every address: it never reveals whether an account exists.
    const data: RequestCodeData = {
      challengeId: issued.challengeId,
      expiresInSeconds: Math.round(CHALLENGE_TTL_MS / 1000),
      resendAfterSeconds: Math.ceil(rules.codePerEmailCooldown.windowMs / 1000),
    };
    sendData(res, data, { status: 202 });
  });

  router.post('/auth/verify-code', async (req, res) => {
    await limit([{ rule: rules.verifyPerIp, subject: req.ip ?? 'unknown' }]);
    const { challengeId, code } = parseOrThrow(VerifyCodeBodySchema, req.body);
    const result = await deps.challenges.consume(challengeId, code);
    if (!result.ok) {
      if (result.reason === 'invalid') {
        const left = result.attemptsRemaining;
        throw new AppError(400, 'CODE_INVALID', left ? `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : "That code isn't right.");
      }
      throw new AppError(400, 'CODE_EXPIRED', 'This code has expired or was already used. Request a new code.');
    }

    const user = await upsertVerifiedUser(deps.sequelize, result.email, deps.clock);
    // New session id on sign-in (prevents session fixation), then a fresh CSRF token for the new session.
    await promisify((cb) => req.session.regenerate(cb));
    req.session.userId = user.id;
    req.session.authAt = deps.clock.now().getTime();
    req.session.csrfToken = newCsrfToken();
    await promisify((cb) => req.session.save(cb));
    const data: VerifyCodeData = { user: toOwner(user), csrfToken: req.session.csrfToken };
    sendData(res, data);
  });

  router.get('/auth/me', requireOwner, async (req, res) => {
    const user = await findUserById(deps.sequelize, req.ownerId as string);
    if (!user) {
      await promisify((cb) => req.session.destroy(cb));
      throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }
    sendData(res, { user: toOwner(user) });
  });

  /** Idempotent: signing out twice is fine. The old cookie stops working because the row is deleted. */
  router.post('/auth/logout', async (req, res) => {
    await promisify((cb) => req.session.destroy(cb));
    res.clearCookie(sessionCookieName(deps.secureCookies), sessionCookieOptions(deps.secureCookies));
    sendNoContent(res);
  });

  return router;
}
