import { createHmac } from 'node:crypto';
import { QueryTypes, type Sequelize } from 'sequelize';
import { systemClock, type Clock } from './clock.js';

export type RateRule = { name: string; limit: number; windowMs: number };
export type RateDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** Sign-in limits. Tuned for people, not scripts; revisit with real traffic. */
export const AUTH_RATE_RULES = {
  /** Resend cooldown: one code per address per minute. */
  codePerEmailCooldown: { name: 'code-email-1m', limit: 1, windowMs: 60_000 },
  codePerEmailHour: { name: 'code-email-1h', limit: 5, windowMs: 60 * 60_000 },
  codePerIpHour: { name: 'code-ip-1h', limit: 30, windowMs: 60 * 60_000 },
  verifyPerIp: { name: 'verify-ip-15m', limit: 30, windowMs: 15 * 60_000 },
} satisfies Record<string, RateRule>;

/**
 * Fixed-window counters shared through PostgreSQL. `consume` checks every rule and counts a hit against each;
 * the request is refused if any rule is exceeded. Subjects (email, IP) are stored only as an HMAC.
 */
export function createRateLimiter(options: { sequelize: Sequelize; keySecret: string; clock?: Clock }) {
  const { sequelize, keySecret } = options;
  const clock = options.clock ?? systemClock;
  const subjectKey = (subject: string) =>
    createHmac('sha256', keySecret).update(`rate-subject:v1:${subject}`).digest('base64url').slice(0, 32);

  return {
    async consume(checks: Array<{ rule: RateRule; subject: string }>): Promise<RateDecision> {
      const now = clock.now().getTime();
      let retryAfterMs = 0;
      for (const { rule, subject } of checks) {
        const windowStart = Math.floor(now / rule.windowMs) * rule.windowMs;
        const windowEnd = windowStart + rule.windowMs;
        const rows = await sequelize.query<{ hits: number }>(
          `INSERT INTO rate_limit_counters (bucket, window_start, hits, expires_at)
           VALUES (:bucket, :windowStart, 1, :expiresAt)
           ON CONFLICT (bucket, window_start) DO UPDATE SET hits = rate_limit_counters.hits + 1
           RETURNING hits`,
          {
            replacements: {
              bucket: `${rule.name}:${subjectKey(subject)}`,
              windowStart: new Date(windowStart),
              expiresAt: new Date(windowEnd),
            },
            type: QueryTypes.SELECT,
          },
        );
        if ((rows[0]?.hits ?? 0) > rule.limit) retryAfterMs = Math.max(retryAfterMs, windowEnd - now);
      }
      return retryAfterMs > 0 ? { allowed: false, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) } : { allowed: true };
    },

    async prune(): Promise<void> {
      await sequelize.query('DELETE FROM rate_limit_counters WHERE expires_at <= :now', {
        replacements: { now: clock.now() },
      });
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
