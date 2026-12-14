import type { MigrationDefinition } from '../migrator.js';

/**
 * Baseline: the database's default time zone is UTC, so every new session (psql, workers, reports) stores and
 * prints timestamps in UTC even without the connection option the API sets. No business tables yet (P06+).
 */
export const migration: MigrationDefinition = {
  name: '0001-utc-baseline',
  async up({ sequelize, transaction }) {
    await sequelize.query(
      `DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC'); END $$;`,
      { transaction },
    );
  },
  async down({ sequelize, transaction }) {
    await sequelize.query(
      `DO $$ BEGIN EXECUTE format('ALTER DATABASE %I RESET timezone', current_database()); END $$;`,
      { transaction },
    );
  },
};
