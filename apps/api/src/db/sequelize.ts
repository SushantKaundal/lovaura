import { Sequelize } from 'sequelize';

/** Upper bound for the readiness probe. A slow database must not make /health/ready hang. */
export const READY_PROBE_TIMEOUT_MS = 1500;

const SYNC_DISABLED_MESSAGE =
  'Schema synchronization is disabled. Change the schema with a reviewed migration (npm run db:migrate).';

export type CreateSequelizeOptions = {
  /** Shown in pg_stat_activity, e.g. "lovaura-api" or "lovaura-migrate". */
  applicationName?: string;
  poolMax?: number;
};

/**
 * Creates the Sequelize instance. Every session runs in UTC, the pool fails fast when the database is
 * unreachable, and runtime schema synchronization (sequelize.sync / Model.sync) is disabled.
 * Connecting is lazy: creating the instance never opens a connection.
 */
export function createSequelize(databaseUrl: string, options: CreateSequelizeOptions = {}): Sequelize {
  const sequelize = new Sequelize(databaseUrl, {
    dialect: 'postgres',
    logging: false,
    timezone: 'UTC', // named zone, so SHOW TimeZone reports UTC (an offset would show <+00>-00)
    benchmark: false,
    pool: { max: options.poolMax ?? 10, min: 0, acquire: 3000, idle: 10_000, evict: 5_000 },
    retry: { max: 1 },
    dialectOptions: {
      application_name: options.applicationName ?? 'lovaura-api',
      connectionTimeoutMillis: 3000,
      // Server-side session time zone, so now() and timestamptz output are UTC as well.
      options: '-c TimeZone=UTC',
    },
    define: { underscored: true, timestamps: true },
  });

  const refuse = (): never => {
    throw new Error(SYNC_DISABLED_MESSAGE);
  };
  // sequelize.sync() and Model.sync() both refuse. Hooks cover models defined later.
  sequelize.addHook('beforeBulkSync', refuse);
  sequelize.addHook('beforeSync', refuse);
  sequelize.sync = (() => Promise.reject(new Error(SYNC_DISABLED_MESSAGE))) as Sequelize['sync'];

  return sequelize;
}

export class ProbeTimeoutError extends Error {
  constructor(ms: number) {
    super(`database probe timed out after ${ms} ms`);
    this.name = 'ProbeTimeoutError';
  }
}

/** Rejects if `promise` does not settle within `ms`. The timer never keeps the process alive. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ProbeTimeoutError(ms)), ms);
    timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** A bounded `SELECT 1`. Resolves when the database answers in time, rejects otherwise. */
export async function probeDatabase(sequelize: Sequelize, timeoutMs = READY_PROBE_TIMEOUT_MS): Promise<void> {
  await withTimeout(sequelize.query('SELECT 1', { raw: true }), timeoutMs);
}
