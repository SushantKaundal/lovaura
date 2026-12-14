import { spawn } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { probeDatabase } from '../../src/db/sequelize.js';
import { listen, shutdownGracefully } from '../../src/server.js';
import { testDatabaseUrl, testSequelize } from './helpers.js';

const apiDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('graceful shutdown', () => {
  it('closes the HTTP server and the database pool', async () => {
    const sequelize = testSequelize();
    const server = await listen(createApp({ checkDatabase: () => probeDatabase(sequelize) }), 0, '127.0.0.1');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    expect((await fetch(`${base}/health/ready`)).status).toBe(200); // opens a pooled connection

    expect(await shutdownGracefully(server, [() => sequelize.close()])).toBe(true);
    expect(server.listening).toBe(false);
    await expect(fetch(`${base}/health/live`)).rejects.toThrow();
    await expect(sequelize.query('SELECT 1')).rejects.toThrow(); // pool is closed
  });

  // Windows cannot deliver SIGTERM to a child process (it is a forced kill there); CI on Linux runs this.
  it.skipIf(process.platform === 'win32')('the API process exits 0 on SIGTERM', async () => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
      cwd: apiDir,
      env: { ...process.env, PORT: '3979', DATABASE_URL: testDatabaseUrl(), TEST_DATABASE_URL: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (d) => (output += String(d)));
    child.stderr.on('data', (d) => (output += String(d)));
    for (let i = 0; i < 100 && !output.includes('listening on'); i++) await new Promise((r) => setTimeout(r, 100));
    expect(output).toContain('listening on');
    expect((await fetch('http://127.0.0.1:3979/api/v1/health/ready')).status).toBe(200);

    const exited = new Promise<number | null>((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    expect(await exited).toBe(0);
    expect(output).toContain('[api] stopped');
  }, 30_000);
});
