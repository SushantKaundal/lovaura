import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiErrorBodySchema, dataEnvelope, JSON_BODY_LIMIT_BYTES } from '../src/index.js';

describe('http contract', () => {
  it('limits JSON bodies to 256 KiB', () => {
    expect(JSON_BODY_LIMIT_BYTES).toBe(262_144);
  });

  it('wraps data with optional meta', () => {
    const schema = dataEnvelope(z.object({ id: z.string() }));
    expect(schema.parse({ data: { id: 'a' } })).toEqual({ data: { id: 'a' } });
    expect(schema.parse({ data: { id: 'a' }, meta: { nextCursor: 'x' } }).meta).toEqual({ nextCursor: 'x' });
    expect(schema.safeParse({ data: { id: 1 } }).success).toBe(false);
  });

  it('requires code, message and requestId on errors; fields are optional', () => {
    const minimal = { error: { code: 'NOT_FOUND', message: 'Not found.', requestId: 'r1' } };
    expect(ApiErrorBodySchema.parse(minimal)).toEqual(minimal);
    const withFields = { error: { ...minimal.error, code: 'VALIDATION_FAILED', fields: [{ path: 'a.b', message: 'Required' }] } };
    expect(ApiErrorBodySchema.parse(withFields).error.fields).toHaveLength(1);
    expect(ApiErrorBodySchema.safeParse({ error: { code: 'X', message: 'm' } }).success).toBe(false);
  });

  it('accepts an error code the client does not know yet', () => {
    expect(ApiErrorBodySchema.safeParse({ error: { code: 'NEW_CODE', message: 'm', requestId: 'r' } }).success).toBe(true);
  });
});
