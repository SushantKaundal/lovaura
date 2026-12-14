import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@lovaura/contracts';
import { AppError, notFound } from './errors.js';
import { redact, type Logger } from './logger.js';

/** body-parser failure types → client errors. Their messages can quote the body, so they are never used. */
const BODY_PARSER_ERRORS: Record<string, () => AppError> = {
  'entity.parse.failed': () => new AppError(400, 'MALFORMED_JSON', 'The request body is not valid JSON.'),
  'entity.too.large': () => new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.'),
  'parameters.too.many': () => new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.'),
  'encoding.unsupported': () => new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The request encoding is not supported.'),
  'charset.unsupported': () => new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The request charset is not supported.'),
  'request.aborted': () => new AppError(400, 'BAD_REQUEST', 'The request was aborted.'),
  'request.size.invalid': () => new AppError(400, 'BAD_REQUEST', 'The request body length is invalid.'),
};

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(notFound());

export function errorHandler(logger: Logger, options: { verbose: boolean }): ErrorRequestHandler {
  return (err: unknown, req, res, _next) => {
    const e = (err ?? {}) as { type?: unknown; name?: unknown; code?: unknown; message?: unknown; stack?: unknown };
    const parserError = typeof e.type === 'string' ? BODY_PARSER_ERRORS[e.type] : undefined;
    const appError = err instanceof AppError ? err : parserError?.();

    if (!appError) {
      // Unexpected: log only safe identifiers. Messages and stacks can contain connection strings or submitted
      // content, so they are logged only in development with LOG_LEVEL=debug, and redacted even then.
      logger.error('unhandled error', {
        requestId: req.id,
        errorName: typeof e.name === 'string' ? e.name : 'unknown',
        errorCode: typeof e.code === 'string' || typeof e.code === 'number' ? String(e.code) : undefined,
      });
      if (options.verbose) {
        logger.debug('unhandled error detail', {
          requestId: req.id,
          detail: redact(typeof e.stack === 'string' ? e.stack : String(e.message ?? '')),
        });
      }
    } else if (appError.status >= 500) {
      logger.warn('server error response', { requestId: req.id, code: appError.code });
    }

    if (res.headersSent) {
      req.socket.destroy(); // the response is already partly sent; the client sees a broken connection
      return;
    }

    const status = appError?.status ?? 500;
    const body: ApiErrorBody = {
      error: {
        code: appError?.code ?? 'INTERNAL_ERROR',
        message: appError?.message ?? 'Something went wrong. Please try again.',
        ...(appError?.fields ? { fields: appError.fields } : {}),
        requestId: req.id,
      },
    };
    if (appError?.headers) res.set(appError.headers);
    res.status(status).json(body);
  };
}
