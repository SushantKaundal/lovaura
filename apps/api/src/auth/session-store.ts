import session, { type SessionData } from 'express-session';
import { QueryTypes, type Sequelize } from 'sequelize';
import { systemClock, type Clock } from './clock.js';

type Callback = (err?: unknown) => void;
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * express-session store on PostgreSQL (`sessions` table). Each row records user_id, so every session of a
 * user can be revoked at once. Expired rows are never returned and are removed by `prune()`.
 */
export class PgSessionStore extends session.Store {
  private readonly sequelize: Sequelize;
  private readonly clock: Clock;

  constructor(options: { sequelize: Sequelize; clock?: Clock }) {
    super();
    this.sequelize = options.sequelize;
    this.clock = options.clock ?? systemClock;
  }

  private expiresAt(sess: SessionData): Date {
    const expires = sess.cookie?.expires;
    return expires ? new Date(expires) : new Date(this.clock.now().getTime() + DEFAULT_TTL_MS);
  }

  override get(sid: string, callback: (err: unknown, session?: SessionData | null) => void): void {
    this.sequelize
      .query<{ data: SessionData }>('SELECT data FROM sessions WHERE sid = :sid AND expires_at > :now', {
        replacements: { sid, now: this.clock.now() },
        type: QueryTypes.SELECT,
      })
      .then((rows) => callback(null, rows[0]?.data ?? null), callback);
  }

  override set(sid: string, sess: SessionData, callback?: Callback): void {
    const now = this.clock.now();
    this.sequelize
      .query(
        `INSERT INTO sessions (sid, user_id, data, expires_at, created_at, updated_at)
         VALUES (:sid, :userId, CAST(:data AS jsonb), :expiresAt, :now, :now)
         ON CONFLICT (sid) DO UPDATE
           SET user_id = EXCLUDED.user_id, data = EXCLUDED.data, expires_at = EXCLUDED.expires_at, updated_at = EXCLUDED.updated_at`,
        {
          replacements: {
            sid,
            userId: sess.userId ?? null,
            data: JSON.stringify(sess),
            expiresAt: this.expiresAt(sess),
            now,
          },
        },
      )
      .then(() => callback?.(), (err) => callback?.(err));
  }

  override touch(sid: string, sess: SessionData, callback?: Callback): void {
    this.sequelize
      .query('UPDATE sessions SET expires_at = :expiresAt, updated_at = :now WHERE sid = :sid', {
        replacements: { sid, expiresAt: this.expiresAt(sess), now: this.clock.now() },
      })
      .then(() => callback?.(), (err) => callback?.(err));
  }

  override destroy(sid: string, callback?: Callback): void {
    this.sequelize
      .query('DELETE FROM sessions WHERE sid = :sid', { replacements: { sid } })
      .then(() => callback?.(), (err) => callback?.(err));
  }

  /** Signs a user out everywhere. */
  async revokeUser(userId: string): Promise<void> {
    await this.sequelize.query('DELETE FROM sessions WHERE user_id = :userId', { replacements: { userId } });
  }

  async prune(): Promise<void> {
    await this.sequelize.query('DELETE FROM sessions WHERE expires_at <= :now', {
      replacements: { now: this.clock.now() },
    });
  }
}
