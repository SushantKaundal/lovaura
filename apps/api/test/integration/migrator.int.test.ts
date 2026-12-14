import { DataTypes, QueryTypes, type Sequelize } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMigrator, type MigrationDefinition } from '../../src/db/migrator.js';
import { createSequelize, probeDatabase } from '../../src/db/sequelize.js';
import { testSequelize } from './helpers.js';

// Fixture migrations use their own metadata table and tables prefixed p03_fixture_, never the real history.
const TABLE = 'schema_migrations_fixture';

const createTable = (name: string): MigrationDefinition['up'] =>
  async ({ queryInterface, transaction }) => {
    await queryInterface.createTable(name, { id: { type: DataTypes.INTEGER, primaryKey: true } }, { transaction });
  };
const dropTable = (name: string): MigrationDefinition['down'] =>
  async ({ queryInterface, transaction }) => {
    await queryInterface.dropTable(name, { transaction });
  };

const fixtures: MigrationDefinition[] = [
  { name: '0001-fixture-a', up: createTable('p03_fixture_a'), down: dropTable('p03_fixture_a') },
  { name: '0002-fixture-b', up: createTable('p03_fixture_b'), down: dropTable('p03_fixture_b') },
];

let sequelize: Sequelize;

async function tableExists(name: string): Promise<boolean> {
  const rows = await sequelize.query('SELECT to_regclass(:name) AS t', {
    replacements: { name: `public.${name}` },
    type: QueryTypes.SELECT,
  });
  return (rows[0] as { t: string | null }).t !== null;
}

async function reset() {
  for (const t of ['p03_fixture_a', 'p03_fixture_b', 'p03_fixture_broken', TABLE]) {
    await sequelize.query(`DROP TABLE IF EXISTS "${t}"`);
  }
}

beforeAll(() => {
  sequelize = testSequelize();
});
beforeEach(reset);
afterAll(async () => {
  await reset();
  await sequelize.close();
});

describe('migration runner (test database)', () => {
  it('applies pending migrations once; a second run is a no-op with metadata intact', async () => {
    const migrator = createMigrator(sequelize, fixtures, { tableName: TABLE });
    expect(await migrator.migrate()).toEqual(['0001-fixture-a', '0002-fixture-b']);
    const first = await migrator.history();

    expect(await migrator.migrate()).toEqual([]);
    const second = await migrator.history();
    expect(second).toEqual(first);
    expect(second.map((r) => r.name)).toEqual(['0001-fixture-a', '0002-fixture-b']);
    expect(await tableExists('p03_fixture_a')).toBe(true);
    expect(await migrator.status()).toEqual({ executed: ['0001-fixture-a', '0002-fixture-b'], pending: [] });
  });

  it('stores applied_at as timestamptz in UTC', async () => {
    await createMigrator(sequelize, fixtures, { tableName: TABLE }).migrate();
    const rows = await sequelize.query<{ type: string; tz: string }>(
      `SELECT format_type(atttypid, atttypmod) AS type, current_setting('TimeZone') AS tz
         FROM pg_attribute WHERE attrelid = :t::regclass AND attname = 'applied_at'`,
      { replacements: { t: TABLE }, type: QueryTypes.SELECT },
    );
    expect(rows[0]).toEqual({ type: 'timestamp with time zone', tz: 'UTC' });
  });

  it('rolls back one step, then all', async () => {
    const migrator = createMigrator(sequelize, fixtures, { tableName: TABLE });
    await migrator.migrate();
    expect(await migrator.rollback(1)).toEqual(['0002-fixture-b']);
    expect(await tableExists('p03_fixture_b')).toBe(false);
    expect(await migrator.status()).toEqual({ executed: ['0001-fixture-a'], pending: ['0002-fixture-b'] });
    expect(await migrator.rollback('all')).toEqual(['0001-fixture-a']);
    expect(await tableExists('p03_fixture_a')).toBe(false);
  });

  it('a failing migration leaves neither its DDL nor a metadata row', async () => {
    const broken: MigrationDefinition = {
      name: '0003-fixture-broken',
      async up(ctx) {
        await createTable('p03_fixture_broken')(ctx);
        throw new Error('boom');
      },
      down: dropTable('p03_fixture_broken'),
    };
    const migrator = createMigrator(sequelize, [...fixtures, broken], { tableName: TABLE });
    await expect(migrator.migrate()).rejects.toThrow(/boom/);
    expect(await tableExists('p03_fixture_broken')).toBe(false);
    expect((await migrator.history()).map((r) => r.name)).toEqual(['0001-fixture-a', '0002-fixture-b']);
  });

  it('two concurrent runners apply each migration exactly once', async () => {
    const other = testSequelize();
    try {
      await Promise.all([
        createMigrator(sequelize, fixtures, { tableName: TABLE }).migrate(),
        createMigrator(other, fixtures, { tableName: TABLE }).migrate(),
      ]);
    } finally {
      await other.close();
    }
    const migrator = createMigrator(sequelize, fixtures, { tableName: TABLE });
    expect((await migrator.history()).map((r) => r.name)).toEqual(['0001-fixture-a', '0002-fixture-b']);
  });
});

describe('runtime database settings', () => {
  it('refuses schema synchronization (sequelize.sync and Model.sync)', async () => {
    await expect(sequelize.sync()).rejects.toThrow(/synchronization is disabled/);
    const Model = sequelize.define('p03_never_created', { id: { type: DataTypes.INTEGER, primaryKey: true } });
    await expect(Model.sync()).rejects.toThrow(/synchronization is disabled/);
    expect(await tableExists('p03_never_created')).toBe(false);
  });

  it('the probe succeeds on the test database and fails fast on a closed port', async () => {
    await expect(probeDatabase(sequelize)).resolves.toBeUndefined();
    const dead = createSequelize('postgres://nobody:nothing@127.0.0.1:1/lovaura_test');
    const started = Date.now();
    try {
      await expect(probeDatabase(dead, 1500)).rejects.toBeTruthy();
    } finally {
      await dead.close();
    }
    expect(Date.now() - started).toBeLessThan(5000);
  });
});
