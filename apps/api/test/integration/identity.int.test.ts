import type { SessionData } from 'express-session';
import { QueryTypes, type Sequelize } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createChallengeService, generateCode } from '../../src/auth/challenges.js';
import { fakeClock } from '../../src/auth/clock.js';
import { PgSessionStore } from '../../src/auth/session-store.js';
import '../../src/auth/session-types.js';
import { findUserById, upsertVerifiedUser } from '../../src/auth/users.js';
import { resetIdentity, testSequelize } from './helpers.js';

const SECRET = 'test-otp-hmac-secret-0123456789abcdef';
let sequelize: Sequelize;

beforeAll(() => {
  sequelize = testSequelize();
});
beforeEach(() => resetIdentity(sequelize));
afterAll(async () => {
  await resetIdentity(sequelize);
  await sequelize.close();
});

function setup() {
  const clock = fakeClock();
  return { clock, challenges: createChallengeService({ sequelize, hmacSecret: SECRET, clock }) };
}

describe('generateCode', () => {
  it('always produces six digits', () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });
});

describe('login challenges (P06 acceptance)', () => {
  it('stores only an HMAC digest, never the code, and normalizes the email', async () => {
    const { challenges } = setup();
    const issued = await challenges.issue('  Meera.Sharma@Example.COM ', '123456');
    const rows = await sequelize.query<{ email: string; code_hmac: string }>(
      'SELECT email, code_hmac FROM login_challenges',
      { type: QueryTypes.SELECT },
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.email).toBe('meera.sharma@example.com');
    expect(rows[0]?.code_hmac).not.toContain('123456');
    expect(issued.expiresAt.toISOString()).toBe('2026-12-14T10:10:00.000Z');
  });

  it('accepts the right code once; a replay fails', async () => {
    const { challenges } = setup();
    const { challengeId, code } = await challenges.issue('meera@example.com');
    expect(await challenges.consume(challengeId, code)).toEqual({ ok: true, email: 'meera@example.com' });
    expect(await challenges.consume(challengeId, code)).toEqual({ ok: false, reason: 'used' });
  });

  it('expires after ten minutes (fake clock)', async () => {
    const { challenges, clock } = setup();
    const a = await challenges.issue('meera@example.com', '111111');
    clock.advance(10 * 60 * 1000 - 1);
    const b = await challenges.issue('aarav@example.com', '222222');
    expect(await challenges.consume(a.challengeId, '111111')).toEqual({ ok: true, email: 'meera@example.com' });
    clock.advance(10 * 60 * 1000);
    expect(await challenges.consume(b.challengeId, '222222')).toEqual({ ok: false, reason: 'expired' });
  });

  it('counts wrong codes and locks after five, even for the right code', async () => {
    const { challenges } = setup();
    const { challengeId } = await challenges.issue('meera@example.com', '424242');
    for (let i = 1; i <= 4; i++) {
      expect(await challenges.consume(challengeId, '000000')).toEqual({ ok: false, reason: 'invalid', attemptsRemaining: 5 - i });
    }
    expect(await challenges.consume(challengeId, '000000')).toEqual({ ok: false, reason: 'locked' });
    expect(await challenges.consume(challengeId, '424242')).toEqual({ ok: false, reason: 'locked' });
    const [row] = await sequelize.query<{ attempts: number }>('SELECT attempts FROM login_challenges', { type: QueryTypes.SELECT });
    expect(row?.attempts).toBe(5);
  });

  it('a resend invalidates the earlier challenge, including for a differently cased email', async () => {
    const { challenges } = setup();
    const first = await challenges.issue('Meera@Example.com', '111111');
    const second = await challenges.issue('meera@example.COM', '222222');
    expect(await challenges.consume(first.challengeId, '111111')).toEqual({ ok: false, reason: 'used' });
    expect(await challenges.consume(second.challengeId, '222222')).toEqual({ ok: true, email: 'meera@example.com' });
  });

  it('rejects malformed ids and codes without touching the database row', async () => {
    const { challenges } = setup();
    const { challengeId } = await challenges.issue('meera@example.com', '123456');
    expect(await challenges.consume('not-a-uuid', '123456')).toEqual({ ok: false, reason: 'invalid' });
    expect(await challenges.consume(challengeId, '12345')).toEqual({ ok: false, reason: 'invalid' });
    expect(await challenges.consume('00000000-0000-4000-8000-000000000000', '123456')).toEqual({ ok: false, reason: 'not_found' });
    expect(await challenges.consume(challengeId, '123456')).toMatchObject({ ok: true });
  });

  it('two simultaneous valid submissions: exactly one succeeds', async () => {
    const { challenges } = setup();
    for (let round = 0; round < 5; round++) {
      const { challengeId, code } = await challenges.issue(`race${round}@example.com`);
      const results = await Promise.all(Array.from({ length: 4 }, () => challenges.consume(challengeId, code)));
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === 'used')).toBe(true);
    }
  });

  it('two simultaneous issues for one email leave exactly one open challenge', async () => {
    const { challenges } = setup();
    await Promise.all([challenges.issue('meera@example.com'), challenges.issue('MEERA@example.com')]);
    const open = await sequelize.query(
      'SELECT id FROM login_challenges WHERE consumed_at IS NULL AND invalidated_at IS NULL',
      { type: QueryTypes.SELECT },
    );
    expect(open).toHaveLength(1);
  });

  it('prune removes long-expired challenges only', async () => {
    const { challenges, clock } = setup();
    await challenges.issue('old@example.com');
    clock.advance(2 * 24 * 60 * 60 * 1000);
    await challenges.issue('new@example.com');
    await challenges.prune();
    const rows = await sequelize.query<{ email: string }>('SELECT email FROM login_challenges', { type: QueryTypes.SELECT });
    expect(rows.map((r) => r.email)).toEqual(['new@example.com']);
  });
});

describe('users', () => {
  it('one user per normalized email, safe under concurrent upserts', async () => {
    const clock = fakeClock();
    const users = await Promise.all([
      upsertVerifiedUser(sequelize, 'Meera@Example.com', clock),
      upsertVerifiedUser(sequelize, 'meera@example.com', clock),
      upsertVerifiedUser(sequelize, ' MEERA@EXAMPLE.COM', clock),
    ]);
    expect(new Set(users.map((u) => u.id)).size).toBe(1);
    expect(users[0]?.email).toBe('meera@example.com');
    expect((await findUserById(sequelize, users[0]!.id))?.email).toBe('meera@example.com');
    expect(await findUserById(sequelize, 'nope')).toBeUndefined();
  });

  it('the database itself refuses a non-normalized email', async () => {
    await expect(
      sequelize.query("INSERT INTO users (email, verified_at) VALUES ('Mixed@Case.com', now())"),
    ).rejects.toThrow();
  });
});

describe('session store', () => {
  const cookie = (expires: string) => ({ originalMaxAge: null, expires: new Date(expires) }) as never;
  const call = <T>(fn: (cb: (err: unknown, value?: T) => void) => void) =>
    new Promise<T | undefined>((resolve, reject) => fn((err, value) => (err ? reject(err) : resolve(value))));

  it('stores, reads, revokes per user, and hides expired sessions', async () => {
    const clock = fakeClock();
    const store = new PgSessionStore({ sequelize, clock });
    const user = await upsertVerifiedUser(sequelize, 'meera@example.com', clock);
    await call((cb) => store.set('s1', { cookie: cookie('2026-12-21T10:00:00Z'), userId: user.id }, cb));
    await call((cb) => store.set('s2', { cookie: cookie('2026-12-21T10:00:00Z'), userId: user.id }, cb));
    await call((cb) => store.set('anon', { cookie: cookie('2026-12-14T11:00:00Z'), csrfToken: 't' }, cb));

    expect((await call((cb) => store.get('s1', cb as never)) as SessionData | null)?.userId).toBe(user.id);
    await store.revokeUser(user.id);
    expect(await call((cb) => store.get('s1', cb))).toBeNull();
    expect(await call((cb) => store.get('s2', cb))).toBeNull();

    expect((await call((cb) => store.get('anon', cb as never)) as SessionData | null)?.csrfToken).toBe('t');
    clock.advance(2 * 60 * 60 * 1000);
    expect(await call((cb) => store.get('anon', cb))).toBeNull();
    await store.prune();
    expect(await sequelize.query('SELECT sid FROM sessions', { type: QueryTypes.SELECT })).toHaveLength(0);
  });
});
