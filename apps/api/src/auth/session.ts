import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import session, { type Store } from 'express-session';
import { CSRF_HEADER } from '@lovaura/contracts';
import { AppError } from '../http/errors.js';
import type { Clock } from './clock.js';
import './session-types.js';

/** Absolute lifetime of a signed-in session, however active it is. */
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by requireOwner. */
    ownerId?: string;
  }
}

/** `__Host-` (Secure, host-only, path /) on HTTPS; a plain name on local HTTP, where Secure is impossible. */
export function sessionCookieName(secure: boolean): string {
  return secure ? '__Host-lovaura_sid' : 'lovaura_sid';
}

export function sessionCookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' };
}

/**
 * HttpOnly, SameSite=Lax, Secure on HTTPS, 7-day max age, no Domain attribute (host-only). Sessions are only
 * stored once something is written (CSRF token or sign-in). `proxy` follows the app's trust-proxy setting.
 */
export function createSessionMiddleware(options: { store: Store; secret: string; secure: boolean }): RequestHandler {
  return session({
    name: sessionCookieName(options.secure),
    secret: options.secret,
    store: options.store,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    unset: 'destroy',
    cookie: { ...sessionCookieOptions(options.secure), maxAge: SESSION_MAX_AGE_MS },
  });
}

export const newCsrfToken = () => randomBytes(32).toString('base64url');

export function promisify(fn: (cb: (err?: unknown) => void) => void): Promise<void> {
  return new Promise((resolve, reject) => fn((err) => (err ? reject(err) : resolve())));
}

/** Ends signed-in sessions 7 days after sign-in, even if they were used every day since. */
export function enforceSessionLifetime(clock: Clock): RequestHandler {
  return (req, _res, next) => {
    const authAt = req.session?.authAt;
    if (req.session?.userId && (!authAt || clock.now().getTime() - authAt >= SESSION_MAX_AGE_MS)) {
      req.session.regenerate((err) => next(err));
      return;
    }
    next();
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestOrigin(req: Request): string | undefined {
  const origin = req.get('origin');
  if (origin && origin !== 'null') return origin;
  const referer = req.get('referer');
  if (referer && URL.canParse(referer)) return new URL(referer).origin;
  return undefined;
}

function sameToken(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Every unsafe request (including sign-in) needs an allowed Origin (or Referer) and the session's CSRF token
 * in X-CSRF-Token. The only exception is the signed webhook path, mounted before this middleware.
 */
export function csrfProtection(allowedOrigins: readonly string[]): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = requestOrigin(req);
    if (!origin || !allowedOrigins.includes(origin)) {
      return next(new AppError(403, 'CSRF_INVALID', 'This request came from an unexpected page. Reload Lovaura and try again.'));
    }
    const sent = req.get(CSRF_HEADER);
    const expected = req.session?.csrfToken;
    if (!sent || !expected || !sameToken(sent, expected)) {
      return next(new AppError(403, 'CSRF_INVALID', 'Your session has changed. Reload the page and try again.'));
    }
    next();
  };
}

/** Owner-only routes: 401 unless a signed-in session is present. */
export const requireOwner: RequestHandler = (req, _res, next) => {
  const userId = req.session?.userId;
  if (!userId) return next(new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.'));
  req.ownerId = userId;
  next();
};
