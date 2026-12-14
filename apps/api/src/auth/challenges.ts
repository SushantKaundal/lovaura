import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { QueryTypes, type Sequelize } from 'sequelize';
import { systemClock, type Clock } from './clock.js';
import { normalizeEmail } from './email.js';

export const CHALLENGE_TTL_MS = 10 * 60 * 1000;
export const MAX_CODE_ATTEMPTS = 5;

export type IssuedChallenge = { challengeId: string; code: string; expiresAt: Date };

export type ConsumeResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'invalid' | 'expired' | 'locked' | 'used' | 'not_found'; attemptsRemaining?: number };

type ChallengeRow = {
  email: string;
  code_hmac: string;
  expires_at: Date;
  attempts: number;
  consumed_at: Date | null;
  invalidated_at: Date | null;
};

/** Six digits from a CSPRNG, leading zeros kept. */
export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * Email login challenges. The code itself is never stored or logged: only an HMAC bound to the challenge id.
 * Issue invalidates every earlier open challenge for the email. Consume locks the row (FOR UPDATE), so of
 * two simultaneous correct submissions exactly one succeeds; wrong codes count attempts and lock at five.
 */
export function createChallengeService(options: {
  sequelize: Sequelize;
  hmacSecret: string;
  clock?: Clock;
  ttlMs?: number;
  maxAttempts?: number;
}) {
  const { sequelize, hmacSecret } = options;
  const clock = options.clock ?? systemClock;
  const ttlMs = options.ttlMs ?? CHALLENGE_TTL_MS;
  const maxAttempts = options.maxAttempts ?? MAX_CODE_ATTEMPTS;

  const digest = (challengeId: string, code: string) =>
    createHmac('sha256', hmacSecret).update(`login-code:v1:${challengeId}:${code}`).digest('base64url');

  return {
    async issue(rawEmail: string, code: string = generateCode()): Promise<IssuedChallenge> {
      const email = normalizeEmail(rawEmail);
      const now = clock.now();
      const challengeId = randomUUID();
      const expiresAt = new Date(now.getTime() + ttlMs);
      await sequelize.transaction(async (transaction) => {
        // Serialize issue per email so a resend and an earlier issue cannot both stay open.
        await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:key))', {
          replacements: { key: `login-challenge:${email}` },
          transaction,
          type: QueryTypes.SELECT,
        });
        await sequelize.query(
          `UPDATE login_challenges SET invalidated_at = :now
            WHERE email = :email AND consumed_at IS NULL AND invalidated_at IS NULL`,
          { replacements: { email, now }, transaction },
        );
        await sequelize.query(
          `INSERT INTO login_challenges (id, email, code_hmac, expires_at, created_at)
           VALUES (:challengeId, :email, :codeHmac, :expiresAt, :now)`,
          { replacements: { challengeId, email, codeHmac: digest(challengeId, code), expiresAt, now }, transaction },
        );
      });
      return { challengeId, code, expiresAt };
    },

    async consume(challengeId: string, code: string): Promise<ConsumeResult> {
      if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code)) return { ok: false, reason: 'invalid' };
      return sequelize.transaction(async (transaction) => {
        const rows = await sequelize.query<ChallengeRow>(
          `SELECT email, code_hmac, expires_at, attempts, consumed_at, invalidated_at
             FROM login_challenges WHERE id = :challengeId FOR UPDATE`,
          { replacements: { challengeId }, transaction, type: QueryTypes.SELECT },
        );
        const row = rows[0];
        if (!row) return { ok: false, reason: 'not_found' } as const;
        if (row.consumed_at || row.invalidated_at) return { ok: false, reason: 'used' } as const;
        const now = clock.now();
        if (new Date(row.expires_at).getTime() <= now.getTime()) return { ok: false, reason: 'expired' } as const;
        if (row.attempts >= maxAttempts) return { ok: false, reason: 'locked' } as const;

        const expected = Buffer.from(row.code_hmac);
        const actual = Buffer.from(digest(challengeId, code));
        const matches = expected.length === actual.length && timingSafeEqual(expected, actual);
        if (!matches) {
          const attempts = row.attempts + 1;
          await sequelize.query('UPDATE login_challenges SET attempts = :attempts WHERE id = :challengeId', {
            replacements: { attempts, challengeId },
            transaction,
          });
          return attempts >= maxAttempts
            ? ({ ok: false, reason: 'locked' } as const)
            : ({ ok: false, reason: 'invalid', attemptsRemaining: maxAttempts - attempts } as const);
        }
        await sequelize.query('UPDATE login_challenges SET consumed_at = :now WHERE id = :challengeId', {
          replacements: { now, challengeId },
          transaction,
        });
        return { ok: true, email: row.email } as const;
      });
    },

    /** Deletes challenges that ended more than `olderThanMs` ago (maintenance). */
    async prune(olderThanMs = 24 * 60 * 60 * 1000): Promise<void> {
      await sequelize.query('DELETE FROM login_challenges WHERE expires_at < :cutoff', {
        replacements: { cutoff: new Date(clock.now().getTime() - olderThanMs) },
      });
    },
  };
}

export type ChallengeService = ReturnType<typeof createChallengeService>;
