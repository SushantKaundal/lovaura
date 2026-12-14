import type { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiErrorBodySchema, JSON_BODY_LIMIT_BYTES } from '@lovaura/contracts';
import { createApp } from '../src/app.js';
import { redact } from '../src/http/logger.js';
import { sendData, sendNoContent } from '../src/http/respond.js';
import { parseOrThrow } from '../src/http/validate.js';
import { captureLogger } from './support.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SUBMITTED = 'guest-private-content-7f3a';
const DB_PASSWORD = 'db-password-canary-91c2';
const CONNECTION_STRING = `postgres://lovaura:${DB_PASSWORD}@127.0.0.1:55432/lovaura_dev`;
const STACK_LINE = /\n\s+at |\.ts:\d+|node_modules/;

const EchoBody = z.object({ couple: z.object({ name: z.string().min(1).max(80) }), guests: z.array(z.number().int()) });

function probeRoutes(router: Router) {
  router.post('/__test/echo', (req, res) => sendData(res, parseOrThrow(EchoBody, req.body)));
  router.get('/__test/meta', (_req, res) => sendData(res, [1, 2], { meta: { nextCursor: 'c2' } }));
  router.post('/__test/created', (_req, res) => sendData(res, { id: 'x' }, { status: 201 }));
  router.delete('/__test/empty', (_req, res) => sendNoContent(res));
  router.get('/__test/throw', () => {
    throw new Error(`connect failed for ${CONNECTION_STRING} while saving "${SUBMITTED}"`);
  });
  router.get('/__test/reject', async () => {
    await Promise.resolve();
    throw Object.assign(new Error(`timeout on ${CONNECTION_STRING}`), { code: 'ETIMEDOUT' });
  });
}

function setup(level: 'info' | 'debug' = 'info', verboseErrors = false) {
  const logger = captureLogger(level);
  const app = createApp({ checkDatabase: async () => {}, logger, verboseErrors, routes: probeRoutes });
  return { app, logger };
}

/** Shared leak assertions for the response text and every log line. */
function expectNoLeaks(texts: string[]) {
  for (const text of texts) {
    expect(text).not.toContain(SUBMITTED);
    expect(text).not.toContain(DB_PASSWORD);
    expect(text).not.toContain('postgres://');
    expect(text).not.toMatch(STACK_LINE);
  }
}

function expectErrorEnvelope(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers['content-type']).toMatch(/application\/json/);
  const body = ApiErrorBodySchema.parse(res.body);
  expect(body.error.code).toBe(code);
  expect(body.error.requestId).toMatch(UUID);
  expect(body.error.requestId).toBe(res.headers['x-request-id']);
  return body;
}

describe('HTTP conventions: success envelope', () => {
  it('wraps data, adds optional meta, preserves status codes', async () => {
    const { app } = setup();
    const meta = await request(app).get('/api/v1/__test/meta');
    expect(meta.status).toBe(200);
    expect(meta.body).toEqual({ data: [1, 2], meta: { nextCursor: 'c2' } });

    const created = await request(app).post('/api/v1/__test/created');
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ data: { id: 'x' } });
  });

  it('returns 204 with an empty body', async () => {
    const res = await request(createApp({ checkDatabase: async () => {}, logger: captureLogger(), routes: probeRoutes })).delete(
      '/api/v1/__test/empty',
    );
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(res.headers['content-type']).toBeUndefined();
  });

  it('sets a request id, no-store and nosniff on every response', async () => {
    const { app } = setup();
    const a = await request(app).get('/api/v1/health/live');
    const b = await request(app).get('/api/v1/health/live');
    expect(a.headers['x-request-id']).toMatch(UUID);
    expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
    expect(a.headers['cache-control']).toBe('no-store');
    expect(a.headers['x-content-type-options']).toBe('nosniff');
    expect(a.headers['x-powered-by']).toBeUndefined();
  });

  it('ignores a client-supplied request id', async () => {
    const res = await request(setup().app).get('/api/v1/health/live').set('X-Request-Id', 'client-chosen-id');
    expect(res.headers['x-request-id']).toMatch(UUID);
  });
});

describe('HTTP conventions: failures (acceptance checks)', () => {
  it('unknown route → 404 NOT_FOUND envelope; the query string is not logged', async () => {
    const { app, logger } = setup();
    const res = await request(app).get(`/api/v1/does-not-exist?token=${SUBMITTED}`);
    expectErrorEnvelope(res, 404, 'NOT_FOUND');
    expect(logger.text()).toContain('"path":"/api/v1/does-not-exist"');
    expectNoLeaks([res.text, logger.text()]);
  });

  it('unknown route outside /api/v1 → the same 404 envelope', async () => {
    const res = await request(setup().app).post('/elsewhere');
    expectErrorEnvelope(res, 404, 'NOT_FOUND');
  });

  it('malformed JSON → 400 MALFORMED_JSON without echoing the body', async () => {
    const { app, logger } = setup();
    const res = await request(app)
      .post('/api/v1/__test/echo')
      .set('Content-Type', 'application/json')
      .send(`{"couple": {"name": "${SUBMITTED}"`);
    expectErrorEnvelope(res, 400, 'MALFORMED_JSON');
    expectNoLeaks([res.text, logger.text()]);
  });

  it('oversized body (> 256 KiB) → 413 PAYLOAD_TOO_LARGE without echoing the body', async () => {
    const { app, logger } = setup();
    const big = JSON.stringify({ couple: { name: SUBMITTED }, filler: 'x'.repeat(JSON_BODY_LIMIT_BYTES) });
    const res = await request(app).post('/api/v1/__test/echo').set('Content-Type', 'application/json').send(big);
    expectErrorEnvelope(res, 413, 'PAYLOAD_TOO_LARGE');
    expectNoLeaks([res.text, logger.text()]);
  });

  it('a body just under the limit is accepted', async () => {
    const { app } = setup();
    const body = { couple: { name: 'Aarav' }, guests: [], pad: 'x'.repeat(JSON_BODY_LIMIT_BYTES - 1024) };
    const res = await request(app).post('/api/v1/__test/echo').send(body);
    expect(res.status).toBe(200);
  });

  it('unexpected exception → 500 INTERNAL_ERROR; no stack, connection string or content in response or logs', async () => {
    const { app, logger } = setup();
    for (const path of ['/api/v1/__test/throw', '/api/v1/__test/reject']) {
      const res = await request(app).get(path);
      const body = expectErrorEnvelope(res, 500, 'INTERNAL_ERROR');
      expect(body.error.message).toBe('Something went wrong. Please try again.');
      expectNoLeaks([res.text]);
    }
    const log = logger.text();
    expect(log).toContain('"msg":"unhandled error"');
    expect(log).toContain('"errorName":"Error"');
    expect(log).toContain('"errorCode":"ETIMEDOUT"');
    expectNoLeaks([log]);
  });

  it('debug detail (development only) is still redacted', async () => {
    const { app, logger } = setup('debug', true);
    await request(app).get('/api/v1/__test/reject');
    expect(logger.text()).toContain('unhandled error detail');
    expect(logger.text()).not.toContain(DB_PASSWORD);
  });

  it('validation errors → 422 VALIDATION_FAILED with field paths, never the submitted values', async () => {
    const { app, logger } = setup();
    const res = await request(app)
      .post('/api/v1/__test/echo')
      .send({ couple: { name: '' }, guests: [1, SUBMITTED] });
    const body = expectErrorEnvelope(res, 422, 'VALIDATION_FAILED');
    expect(body.error.fields?.map((f) => f.path).sort()).toEqual(['couple.name', 'guests.1']);
    expectNoLeaks([res.text, logger.text()]);
  });

  it('a non-JSON content type is not parsed and fails validation', async () => {
    const res = await request(setup().app).post('/api/v1/__test/echo').set('Content-Type', 'text/plain').send(SUBMITTED);
    const body = expectErrorEnvelope(res, 422, 'VALIDATION_FAILED');
    expect(body.error.fields?.[0]?.path).toBe('');
    expect(res.text).not.toContain(SUBMITTED);
  });

  it('readiness failure uses the error envelope (503 NOT_READY)', async () => {
    const app = createApp({ checkDatabase: () => Promise.reject(new Error(CONNECTION_STRING)), logger: captureLogger() });
    const res = await request(app).get('/api/v1/health/ready');
    expectErrorEnvelope(res, 503, 'NOT_READY');
    expectNoLeaks([res.text]);
  });
});

describe('access log', () => {
  it('writes one JSON line per request with safe fields only', async () => {
    const { app, logger } = setup();
    await request(app).post('/api/v1/__test/echo').send({ couple: { name: SUBMITTED }, guests: [] });
    const entries = logger.lines.map((l) => JSON.parse(l) as Record<string, unknown>);
    const access = entries.filter((e) => e.msg === 'request');
    expect(access).toHaveLength(1);
    expect(Object.keys(access[0] ?? {}).sort()).toEqual(
      ['durationMs', 'level', 'method', 'msg', 'path', 'requestId', 'status', 'time'].sort(),
    );
    expectNoLeaks([logger.text()]);
  });
});

describe('redact', () => {
  it('removes credentials from URLs and caps length', () => {
    expect(redact(`x ${CONNECTION_STRING} y`)).toBe('x postgres://[redacted]@127.0.0.1:55432/lovaura_dev y');
    expect(redact('a'.repeat(50), 10)).toBe(`${'a'.repeat(10)}…`);
  });
});
