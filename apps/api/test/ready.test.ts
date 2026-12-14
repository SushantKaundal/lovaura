import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { HealthReadySchema } from '@lovaura/contracts';
import { createApp, type AppDeps } from '../src/app.js';
import { captureLogger } from './support.js';
import { close, listen } from '../src/server.js';

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(close));
});

async function start(deps: AppDeps): Promise<string> {
  const server = await listen(createApp({ logger: captureLogger(), ...deps }), 0, '127.0.0.1');
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
}

describe('readiness', () => {
  it('returns 200 when the database probe succeeds', async () => {
    const base = await start({ checkDatabase: async () => {} });
    const res = await fetch(`${base}/health/ready`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(HealthReadySchema.parse(await res.json()).data.status).toBe('ready');
  });

  it('returns 503 when the probe fails, while liveness stays 200', async () => {
    const base = await start({ checkDatabase: () => Promise.reject(new Error('connect ECONNREFUSED')) });
    const ready = await fetch(`${base}/health/ready`);
    expect(ready.status).toBe(503);
    const text = await ready.text();
    expect(text).toContain('NOT_READY');
    expect(text).not.toContain('ECONNREFUSED');
    expect((await fetch(`${base}/health/live`)).status).toBe(200);
  });

  it('returns 503 within the bound when the probe hangs', async () => {
    const base = await start({ checkDatabase: () => new Promise(() => {}), readyTimeoutMs: 200 });
    const started = Date.now();
    const res = await fetch(`${base}/health/ready`);
    expect(res.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
