/**
 * Migration CLI.
 *   migrate [--test]      apply pending migrations (DATABASE_URL, or TEST_DATABASE_URL with --test)
 *   status  [--test]      list applied and pending migrations
 *   rollback --test [--steps N | --all]   revert migrations; only ever against the isolated test database
 *
 * Root scripts: db:migrate, db:migrate:test, db:status, db:status:test, db:rollback:test.
 */
import { ConfigError, loadDatabaseConfig, loadDotEnvForDevelopment } from '../config/index.js';
import { assertIsolatedTestDatabase, databaseNameOf, UnsafeDatabaseError } from './guard.js';
import { createMigrator } from './migrator.js';
import { migrations } from './migrations/index.js';
import { createSequelize } from './sequelize.js';

const USAGE = 'Usage: db <migrate|status|rollback> [--test] [--steps N | --all]';

function fail(message: string): never {
  console.error(`[db] ERROR: ${message}`);
  process.exit(1);
}

loadDotEnvForDevelopment();

const [command, ...flags] = process.argv.slice(2);
const useTest = flags.includes('--test');
const stepsFlag = flags.indexOf('--steps');
const steps: number | 'all' = flags.includes('--all')
  ? 'all'
  : stepsFlag >= 0
    ? Number.parseInt(flags[stepsFlag + 1] ?? '', 10)
    : 1;

if (!command || !['migrate', 'status', 'rollback'].includes(command)) fail(USAGE);
if (steps !== 'all' && (!Number.isInteger(steps) || steps < 1)) fail('--steps must be a positive whole number');

let config;
try {
  config = loadDatabaseConfig(process.env);
} catch (err) {
  if (err instanceof ConfigError) fail(err.message);
  throw err;
}

const target = useTest ? config.testDatabaseUrl : config.databaseUrl;
if (!target) fail(`${useTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'} is required. Copy .env.example to .env (see README.md).`);

if (command === 'rollback') {
  if (!useTest) fail('rollback only runs against the test database: use npm run db:rollback:test');
  try {
    assertIsolatedTestDatabase({
      target,
      testDatabaseUrl: config.testDatabaseUrl,
      databaseUrl: config.databaseUrl,
      nodeEnv: config.nodeEnv,
    });
  } catch (err) {
    if (err instanceof UnsafeDatabaseError) fail(err.message);
    throw err;
  }
}

const sequelize = createSequelize(target, { applicationName: 'lovaura-migrate', poolMax: 2 });
const migrator = createMigrator(sequelize, migrations, { log: (m) => console.log(`[db] ${m}`) });
const dbName = databaseNameOf(target);

try {
  if (command === 'migrate') {
    const applied = await migrator.migrate();
    console.log(
      applied.length === 0
        ? `[db] ${dbName}: already up to date`
        : `[db] ${dbName}: applied ${applied.length} migration(s)`,
    );
  } else if (command === 'status') {
    const history = await migrator.history();
    const { pending } = await migrator.status();
    console.log(`[db] ${dbName} (${migrator.table})`);
    for (const row of history) console.log(`  applied  ${row.name}  ${row.appliedAt.toISOString()}`);
    for (const name of pending) console.log(`  pending  ${name}`);
    if (history.length === 0 && pending.length === 0) console.log('  (no migrations defined)');
  } else {
    const reverted = await migrator.rollback(steps);
    console.log(`[db] ${dbName}: reverted ${reverted.length} migration(s)`);
  }
} catch (err) {
  // Never print the error object: driver errors can include connection details.
  const e = err as { name?: string; original?: { code?: string }; parent?: { code?: string } };
  const code = e.original?.code ?? e.parent?.code;
  process.exitCode = 1;
  console.error(`[db] ERROR: ${command} failed on ${dbName} (${e.name ?? 'Error'}${code ? `, ${code}` : ''})`);
  if (e.name === 'SequelizeConnectionRefusedError' || code === 'ECONNREFUSED') {
    console.error('[db] Is the database running? Start it with npm run infra:up');
  }
} finally {
  await sequelize.close();
}
