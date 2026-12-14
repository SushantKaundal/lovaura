import { createApp } from './app.js';
import { ConfigError, loadConfig, loadDotEnvForDevelopment } from './config/index.js';
import { createSequelize, probeDatabase } from './db/sequelize.js';
import { createAuth } from './auth/index.js';
import { createSmtpMailer } from './auth/mail.js';
import { createLogger } from './http/logger.js';
import { listen, PortInUseError, shutdownGracefully } from './server.js';

const SHUTDOWN_GRACE_MS = 10_000;

loadDotEnvForDevelopment();

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(`[api] ERROR: ${err.message}`);
    console.error('[api] Copy .env.example to .env and fill in the values (see README.md).');
    process.exit(1);
  }
  throw err;
}

// Lazy: no connection is opened until the first query, so the API starts (and stays live) without a database.
const sequelize = createSequelize(config.databaseUrl);

try {
  const logger = createLogger({ level: config.logLevel });
  const mailer = createSmtpMailer({
    ...config.mail.smtp,
    from: config.mail.from,
    requireAuthenticatedTls: config.nodeEnv === 'production',
  });
  const auth = createAuth({
    sequelize,
    mailer,
    logger,
    sessionSecret: config.sessionSecret,
    otpHmacSecret: config.otpHmacSecret,
    secureCookies: config.secureCookies,
    allowedOrigins: config.allowedOrigins,
  });
  // Housekeeping: expired sessions, old challenges, finished rate windows. Moves to the worker later.
  const maintenance = setInterval(() => {
    auth.prune().catch((err: unknown) => logger.warn('maintenance failed', { errorName: (err as Error)?.name ?? 'unknown' }));
  }, 15 * 60_000);
  maintenance.unref();
  const app = createApp({
    checkDatabase: () => probeDatabase(sequelize),
    logger,
    auth,
    verboseErrors: config.nodeEnv === 'development' && config.logLevel === 'debug',
    trustProxyHops: config.trustProxyHops,
  });
  const server = await listen(app, config.port, config.host);
  console.log(`[api] listening on http://${config.host}:${config.port}/api/v1 (${config.nodeEnv})`);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[api] ${signal} received, shutting down`);
    // If draining takes too long, exit anyway. unref() so this timer alone never keeps the process alive.
    setTimeout(() => {
      console.error('[api] shutdown timed out, exiting');
      process.exit(1);
    }, SHUTDOWN_GRACE_MS).unref();
    // Stop accepting connections, finish in-flight requests, then release pooled database connections.
    clearInterval(maintenance);
    const ok = await shutdownGracefully(server, [async () => mailer.close(), () => sequelize.close()]);
    console.log('[api] stopped');
    process.exit(ok ? 0 : 1);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
} catch (err) {
  if (err instanceof PortInUseError) {
    console.error(`[api] ERROR: ${err.message}`);
  } else {
    console.error('[api] ERROR: failed to start', err instanceof Error ? err.name : 'unknown error');
  }
  await sequelize.close().catch(() => {});
  process.exit(1);
}
