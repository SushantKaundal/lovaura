import type { MigrationDefinition } from '../migrator.js';

/**
 * Owner identity (P06): one verified, normalized email per user; revocable server sessions
 * (express-session store with a user_id column so every session of a user can be revoked); and
 * single-use email login challenges (HMAC digest only, never the code).
 */
export const migration: MigrationDefinition = {
  name: '0002-owner-identity',
  async up({ sequelize, transaction }) {
    await sequelize.query(
      `CREATE TABLE users (
         id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
         email text NOT NULL,
         verified_at timestamptz NOT NULL,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now(),
         CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
         CONSTRAINT users_email_unique UNIQUE (email)
       );

       CREATE TABLE sessions (
         sid text PRIMARY KEY,
         user_id uuid NULL REFERENCES users(id) ON DELETE CASCADE,
         data jsonb NOT NULL,
         expires_at timestamptz NOT NULL,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now()
       );
       CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);
       CREATE INDEX sessions_user_id_idx ON sessions (user_id) WHERE user_id IS NOT NULL;

       CREATE TABLE login_challenges (
         id uuid PRIMARY KEY,
         email text NOT NULL,
         code_hmac text NOT NULL,
         expires_at timestamptz NOT NULL,
         attempts smallint NOT NULL DEFAULT 0,
         consumed_at timestamptz NULL,
         invalidated_at timestamptz NULL,
         created_at timestamptz NOT NULL,
         CONSTRAINT login_challenges_email_normalized CHECK (email = lower(btrim(email))),
         CONSTRAINT login_challenges_attempts_range CHECK (attempts BETWEEN 0 AND 100)
       );
       CREATE INDEX login_challenges_email_created_idx ON login_challenges (email, created_at DESC);
       CREATE INDEX login_challenges_expires_at_idx ON login_challenges (expires_at);`,
      { transaction },
    );
  },
  async down({ sequelize, transaction }) {
    await sequelize.query('DROP TABLE login_challenges; DROP TABLE sessions; DROP TABLE users;', { transaction });
  },
};
