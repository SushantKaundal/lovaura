import { QueryTypes, type Sequelize } from 'sequelize';
import type { Clock } from './clock.js';
import { normalizeEmail } from './email.js';

export type User = { id: string; email: string; verifiedAt: Date; createdAt: Date };

type UserRow = { id: string; email: string; verified_at: Date; created_at: Date };
const toUser = (r: UserRow): User => ({
  id: r.id,
  email: r.email,
  verifiedAt: new Date(r.verified_at),
  createdAt: new Date(r.created_at),
});

/** Creates the user on first verified sign-in, or returns the existing one. Safe to repeat and to race. */
export async function upsertVerifiedUser(sequelize: Sequelize, rawEmail: string, clock: Clock): Promise<User> {
  const email = normalizeEmail(rawEmail);
  const now = clock.now();
  const rows = await sequelize.query<UserRow>(
    `INSERT INTO users (email, verified_at, created_at, updated_at) VALUES (:email, :now, :now, :now)
     ON CONFLICT (email) DO UPDATE SET updated_at = EXCLUDED.updated_at
     RETURNING id, email, verified_at, created_at`,
    { replacements: { email, now }, type: QueryTypes.SELECT },
  );
  return toUser(rows[0] as UserRow);
}

export async function findUserById(sequelize: Sequelize, id: string): Promise<User | undefined> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
  const rows = await sequelize.query<UserRow>('SELECT id, email, verified_at, created_at FROM users WHERE id = :id', {
    replacements: { id },
    type: QueryTypes.SELECT,
  });
  return rows[0] ? toUser(rows[0]) : undefined;
}
