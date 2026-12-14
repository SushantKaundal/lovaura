import type { Sequelize } from 'sequelize';
import { loadDatabaseConfig, loadDotEnvForDevelopment } from '../../src/config/index.js';
import { assertIsolatedTestDatabase } from '../../src/db/guard.js';
import { createSequelize } from '../../src/db/sequelize.js';

/** The isolated test database URL. Integration tests refuse to run against anything else. */
export function testDatabaseUrl(): string {
  loadDotEnvForDevelopment();
  const config = loadDatabaseConfig(process.env);
  assertIsolatedTestDatabase({
    target: config.testDatabaseUrl,
    testDatabaseUrl: config.testDatabaseUrl,
    databaseUrl: config.databaseUrl,
    nodeEnv: config.nodeEnv,
  });
  return config.testDatabaseUrl as string;
}

export function testSequelize(): Sequelize {
  return createSequelize(testDatabaseUrl(), { applicationName: 'lovaura-test', poolMax: 4 });
}

/** Empties identity tables between tests (test database only, guarded above). */
export async function resetIdentity(sequelize: Sequelize): Promise<void> {
  await sequelize.query('TRUNCATE sessions, login_challenges, users, rate_limit_counters RESTART IDENTITY CASCADE');
}
