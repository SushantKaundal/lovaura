import type { FieldIssue } from '@lovaura/contracts';
import type { z } from 'zod';
import { validationFailed } from './errors.js';

/** Zod issues → field issues with dot paths. Messages describe the rule, never the submitted value. */
export function toFieldIssues(error: z.ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

/** Parses `value` or throws a 422 VALIDATION_FAILED AppError listing every invalid field. */
export function parseOrThrow<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw validationFailed(toFieldIssues(result.error));
  return result.data;
}
