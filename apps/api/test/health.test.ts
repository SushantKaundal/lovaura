import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { HealthLiveSchema } from '@lovaura/contracts';
import { createApp } from '../src/app.js';
import { captureLogger } from './support.js';
import { close, listen, PortInUseError } from '../src/server.js';

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(close));
});

async function start(port = 0): Promise<{ server: Server; port: number }> {
  const server = await listen(createApp({ checkDatabase: async () => {}, logger: captureLogger() }), port, '127.0.0.1');
  servers.push(server);
  return { server, port: (server.address() as AddressInfo).port };
}

describe('API smoke', () => {
  it('GET /api/v1/health/live returns 200 with the contract body', async () => {
    const { port } = await start();
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/health/live`);
    expect(res.status).toBe(200);
    expect(HealthLiveSchema.parse(await res.json())).toEqual({ data: { status: 'ok', service: 'api' } });
  });

  it('unknown routes are not served as health', async () => {
    const { port } = await start();
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/nope`);
    expect(res.status).toBe(404);
  });

  it('a second server on the same port fails with a clear PortInUseError', async () => {
    const { port } = await start();
    const second = listen(createApp({ checkDatabase: async () => {}, logger: captureLogger() }), port, '127.0.0.1');
    await expect(second).rejects.toBeInstanceOf(PortInUseError);
    await expect(second).rejects.toThrow(/already in use/);
  });
});
