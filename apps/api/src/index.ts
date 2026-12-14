import { createApp } from './app.js';
import { ConfigError, loadConfig, loadDotEnvForDevelopment } from './config/index.js';
import { close, listen, PortInUseError } from './server.js';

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

try {
  const server = await listen(createApp(), config.port, config.host);
  console.log(`[api] listening on http://${config.host}:${config.port}/api/v1 (${config.nodeEnv})`);

  const shutdown = (signal: string) => {
    console.log(`[api] ${signal} received, shutting down`);
    close(server).then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
} catch (err) {
  if (err instanceof PortInUseError) {
    console.error(`[api] ERROR: ${err.message}`);
  } else {
    console.error('[api] ERROR: failed to start', err);
  }
  process.exit(1);
}
