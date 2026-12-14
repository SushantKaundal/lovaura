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
