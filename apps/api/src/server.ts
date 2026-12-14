import type { Server } from 'node:http';
import type { Express } from 'express';

export class PortInUseError extends Error {
  readonly code = 'EADDRINUSE';
  constructor(readonly port: number, readonly host: string) {
    super(
      `Port ${port} on ${host} is already in use. Another Lovaura API (or another program) is running. ` +
        `Stop it, or set PORT to a free port.`,
    );
    this.name = 'PortInUseError';
  }
}

/** Starts listening and resolves once the port is bound. Rejects with PortInUseError on a conflict. */
export function listen(app: Express, port: number, host: string): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);
    server.once('listening', () => resolve(server));
    server.once('error', (err: NodeJS.ErrnoException) => {
      reject(err.code === 'EADDRINUSE' ? new PortInUseError(port, host) : err);
    });
  });
}

export function close(server: Server): Promise<void> {
  return new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
}

/**
 * Graceful stop: refuse new connections, drop idle keep-alive sockets, let in-flight requests finish, then
 * run each closer (database pool, etc.) in order. Resolves true only if every step succeeded.
 */
export async function shutdownGracefully(server: Server, closers: Array<() => Promise<void>>): Promise<boolean> {
  let ok = true;
  try {
    const closing = close(server);
    server.closeIdleConnections();
    await closing;
  } catch {
    ok = false;
  }
  for (const closer of closers) {
    try {
      await closer();
    } catch {
      ok = false;
    }
  }
  return ok;
}
