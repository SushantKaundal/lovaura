import { z } from 'zod';

/** Largest JSON request body the API accepts. Larger bodies get 413 PAYLOAD_TOO_LARGE. */
export const JSON_BODY_LIMIT_BYTES = 256 * 1024;

/** Every API response carries this header; error bodies repeat it as error.requestId. */
export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Stable error codes. The UI maps codes (never messages) to actions. The schema still accepts unknown
 * strings so an older web build keeps working when the API adds a code.
 */
export const ERROR_CODES = [
  'BAD_REQUEST',
  'MALFORMED_JSON',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'REVISION_CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'VALIDATION_FAILED',
  'RATE_LIMITED',
  'CSRF_INVALID',
  'CODE_INVALID',
  'CODE_EXPIRED',
  'INTERNAL_ERROR',
  'NOT_READY',
  'SERVICE_UNAVAILABLE',
] as const;

export type KnownErrorCode = (typeof ERROR_CODES)[number];

/** Codes the web client produces itself when no API error body is available. */
export const CLIENT_ERROR_CODES = ['NETWORK_ERROR', 'UNEXPECTED_RESPONSE', 'ABORTED'] as const;
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];

/** One invalid field. `path` is dot-separated, e.g. "couple.partnerOne.name" or "events.0.startsAt". */
export const FieldIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});
export type FieldIssue = z.infer<typeof FieldIssueSchema>;

export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    fields: z.array(FieldIssueSchema).optional(),
    requestId: z.string().min(1),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export const MetaSchema = z.record(z.string(), z.unknown());
export type Meta = z.infer<typeof MetaSchema>;

/** Success envelope `{ data, meta? }` around a data schema. */
export function dataEnvelope<T extends z.ZodType>(data: T) {
  return z.object({ data, meta: MetaSchema.optional() });
}
