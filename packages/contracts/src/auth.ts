import { z } from 'zod';

/** Header carrying the session-bound CSRF token on unsafe requests. */
export const CSRF_HEADER = 'x-csrf-token';

export const OwnerSchema = z.object({ id: z.uuid(), email: z.string() });
export type Owner = z.infer<typeof OwnerSchema>;

export const CsrfDataSchema = z.object({ csrfToken: z.string().min(20) });

export const RequestCodeBodySchema = z.object({ email: z.string().max(320) });
/** Always 202: the response is the same for every address. */
export const RequestCodeDataSchema = z.object({
  challengeId: z.uuid(),
  expiresInSeconds: z.number().int().positive(),
  resendAfterSeconds: z.number().int().positive(),
});
export type RequestCodeData = z.infer<typeof RequestCodeDataSchema>;

export const VerifyCodeBodySchema = z.object({
  challengeId: z.uuid('This sign-in link is not valid. Request a new code.'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});
/** The session id rotated, so the response carries the new CSRF token. */
export const VerifyCodeDataSchema = z.object({ user: OwnerSchema, csrfToken: z.string().min(20) });
export type VerifyCodeData = z.infer<typeof VerifyCodeDataSchema>;

export const MeDataSchema = z.object({ user: OwnerSchema });
