import type { MigrationDefinition } from '../migrator.js';

/**
 * Shared fixed-window rate-limit counters (P07). Kept in PostgreSQL so every API process sees the same
 * counts. Bucket keys hold an HMAC of the email or IP, never the raw value.
 */
export const migration: MigrationDefinition = {
  name: '0003-rate-limits',
  async up({ sequelize, transaction }) {
    await sequelize.query(
      `CREATE TABLE rate_limit_counters (
         bucket text NOT NULL,
         window_start timestamptz NOT NULL,
         hits integer NOT NULL,
         expires_at timestamptz NOT NULL,
         PRIMARY KEY (bucket, window_start)
       );
       CREATE INDEX rate_limit_counters_expires_at_idx ON rate_limit_counters (expires_at);`,
      { transaction },
    );
  },
  async down({ sequelize, transaction }) {
    await sequelize.query('DROP TABLE rate_limit_counters;', { transaction });
  },
};
