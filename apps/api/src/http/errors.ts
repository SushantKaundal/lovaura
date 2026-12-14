import type { FieldIssue, KnownErrorCode } from '@lovaura/contracts';

/**
 * An error the API reports to the client as-is. `message` must be safe for browsers: never include
 * submitted values, secrets or internal details. Anything that is not an AppError becomes a generic 500.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: KnownErrorCode;
  readonly fields: FieldIssue[] | undefined;
  readonly headers: Record<string, string> | undefined;

  constructor(
    status: number,
    code: KnownErrorCode,
    message: string,
    extra: { fields?: FieldIssue[]; headers?: Record<string, string> } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = extra.fields;
    this.headers = extra.headers;
  }
}

export const notFound = (message = 'Not found.') => new AppError(404, 'NOT_FOUND', message);
export const badRequest = (message = 'The request could not be understood.') => new AppError(400, 'BAD_REQUEST', message);
export const validationFailed = (fields: FieldIssue[], message = 'Some fields need attention.') =>
  new AppError(422, 'VALIDATION_FAILED', message, { fields });
