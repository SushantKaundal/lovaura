import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { REQUEST_ID_HEADER } from '@lovaura/contracts';
import type { Logger } from './logger.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** Server-generated id for this request; echoed in the X-Request-Id header and error bodies. */
    id: string;
  }
}

/** Path without the query string (queries may carry tokens), capped so a long URL cannot flood logs. */
export function safePath(originalUrl: string): string {
  const path = originalUrl.split('?')[0] ?? '';
  return path.length > 200 ? `${path.slice(0, 200)}…` : path;
}

/**
 * Assigns a request id (always server-generated, so clients cannot inject log content), sets baseline
 * headers, and writes one access-log line per response.
 */
export function requestContext(logger: Logger): RequestHandler {
  return (req, res, next) => {
    req.id = randomUUID();
    res.setHeader(REQUEST_ID_HEADER, req.id);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      logger.info('request', {
        requestId: req.id,
        method: req.method,
        path: safePath(req.originalUrl),
        status: res.statusCode,
        durationMs: Number((process.hrtime.bigint() - started) / 1_000_000n),
      });
    });
    next();
  };
}
