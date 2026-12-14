import type { QueryInterface, Sequelize, Transaction } from 'sequelize';
import { QueryTypes } from 'sequelize';
import { Umzug, type UmzugStorage } from 'umzug';

export type MigrationContext = {
  sequelize: Sequelize;
  queryInterface: QueryInterface;
  /** Pass this to every query so the migration and its metadata row commit or roll back together. */
  transaction: Transaction;
};

export type MigrationDefinition = {
  /** `NNNN-short-description`, ascending. Never rename a migration once it has run anywhere. */
  name: string;
  up(ctx: MigrationContext): Promise<void>;
  down(ctx: MigrationContext): Promise<void>;
};

export type MigratorOptions = {
  /** Metadata table. Tests use their own table so they never touch the real migration history. */
  tableName?: string;
  log?: (message: string) => void;
};

export type MigrationStatus = { executed: string[]; pending: string[] };

const NAME_PATTERN = /^\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TABLE_PATTERN = /^[a-z_][a-z0-9_]*$/;

export function assertValidMigrationList(migrations: readonly MigrationDefinition[]): void {
  const seen = new Set<string>();
  let previous = '';
  for (const m of migrations) {
    if (!NAME_PATTERN.test(m.name)) throw new Error(`Migration name "${m.name}" must look like 0001-short-description`);
    if (seen.has(m.name)) throw new Error(`Duplicate migration name "${m.name}"`);
    if (m.name <= previous) throw new Error(`Migration "${m.name}" is out of order (after "${previous}")`);
    seen.add(m.name);
    previous = m.name;
  }
}

/**
 * Umzug-based runner over an explicit, reviewed list of migrations.
 *
 * Each migration runs in its own transaction (PostgreSQL DDL is transactional). Inside that transaction the
 * runner takes an advisory lock, re-checks the metadata table, runs the migration and writes the metadata
 * row, so a failed migration leaves no trace and two concurrent runners apply each migration exactly once.
 */
export function createMigrator(
  sequelize: Sequelize,
  migrations: readonly MigrationDefinition[],
  options: MigratorOptions = {},
) {
  assertValidMigrationList(migrations);
  const table = options.tableName ?? 'schema_migrations';
  if (!TABLE_PATTERN.test(table)) throw new Error(`Invalid migration table name "${table}"`);
  const log = options.log ?? (() => {});
  const queryInterface = sequelize.getQueryInterface();

  const lock = (transaction: Transaction) =>
    sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:key))', {
      replacements: { key: `lovaura:migrations:${table}` },
      transaction,
      type: QueryTypes.SELECT,
    });

  const ensureTable = () =>
    sequelize.transaction(async (transaction) => {
      await lock(transaction);
      await sequelize.query(
        `CREATE TABLE IF NOT EXISTS "${table}" (
           name text PRIMARY KEY,
           applied_at timestamptz NOT NULL DEFAULT now()
         )`,
        { transaction },
      );
    });

  const isRecorded = async (name: string, transaction: Transaction) => {
    const rows = await sequelize.query(`SELECT 1 FROM "${table}" WHERE name = :name`, {
      replacements: { name },
      transaction,
      type: QueryTypes.SELECT,
    });
    return rows.length > 0;
  };

  // Metadata rows are written inside each migration's transaction (below), so the storage only reads.
  const storage: UmzugStorage = {
    async executed() {
      await ensureTable();
      const rows = await sequelize.query<{ name: string }>(`SELECT name FROM "${table}" ORDER BY name`, {
        type: QueryTypes.SELECT,
      });
      return rows.map((r) => r.name);
    },
    async logMigration() {},
    async unlogMigration() {},
  };

  const umzug = new Umzug({
    migrations: migrations.map((m) => ({
      name: m.name,
      up: () =>
        sequelize.transaction(async (transaction) => {
          await lock(transaction);
          if (await isRecorded(m.name, transaction)) return; // another runner got there first
          await m.up({ sequelize, queryInterface, transaction });
          await sequelize.query(`INSERT INTO "${table}" (name) VALUES (:name)`, {
            replacements: { name: m.name },
            transaction,
          });
          log(`applied ${m.name}`);
        }),
      down: () =>
        sequelize.transaction(async (transaction) => {
          await lock(transaction);
          if (!(await isRecorded(m.name, transaction))) return;
          await m.down({ sequelize, queryInterface, transaction });
          await sequelize.query(`DELETE FROM "${table}" WHERE name = :name`, {
            replacements: { name: m.name },
            transaction,
          });
          log(`reverted ${m.name}`);
        }),
    })),
    storage,
    logger: undefined,
  });

  return {
    table,
    /** Applies every pending migration in order. Returns the names that were pending. */
    async migrate(): Promise<string[]> {
      const applied = await umzug.up();
      return applied.map((m) => m.name);
    },
    async status(): Promise<MigrationStatus> {
      const executed = (await umzug.executed()).map((m) => m.name);
      const pending = (await umzug.pending()).map((m) => m.name);
      return { executed, pending };
    },
    /** Reverts the newest `steps` migrations (or all of them). Callers must enforce the test-database guard. */
    async rollback(steps: number | 'all' = 1): Promise<string[]> {
      const reverted = steps === 'all' ? await umzug.down({ to: 0 }) : await umzug.down({ step: steps });
      return reverted.map((m) => m.name);
    },
    /** Rows of the metadata table, oldest first (for status output and tests). */
    async history(): Promise<{ name: string; appliedAt: Date }[]> {
      await ensureTable();
      const rows = await sequelize.query<{ name: string; applied_at: Date }>(
        `SELECT name, applied_at FROM "${table}" ORDER BY name`,
        { type: QueryTypes.SELECT },
      );
      return rows.map((r) => ({ name: r.name, appliedAt: new Date(r.applied_at) }));
    },
  };
}

export type Migrator = ReturnType<typeof createMigrator>;
