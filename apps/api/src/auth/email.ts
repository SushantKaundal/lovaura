import { z } from 'zod';

/** Lowercase, trimmed email: the one form stored and compared everywhere. */
export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** Request schema for an owner email (normalized after validation). */
export const OwnerEmailSchema = z
  .string()
  .trim()
  .max(254, 'Email is too long.')
  .pipe(z.email('Enter a valid email address.'))
  .transform(normalizeEmail);
