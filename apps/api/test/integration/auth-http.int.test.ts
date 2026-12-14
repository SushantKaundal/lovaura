import type { Express } from 'express';
import { QueryTypes, type Sequelize } from 'sequelize';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiErrorBodySchema, RequestCodeDataSchema, VerifyCodeDataSchema } from '@lovaura/contracts';
import { createApp } from '../../src/app.js';
import { fakeClock } from '../../src/auth/clock.js';
import { createAuth, requireOwner, type Auth } from '../../src/auth/index.js';
import { createFakeMailer, type Mailer } from '../../src/auth/mail.js';
import { AUTH_RATE_RULES } from '../../src/auth/rate-limit.js';
import { sendData } from '../../src/http/respond.js';
import { captureLogger } from '../support.js';
import { resetIdentity, testSequelize } from './helpers.js';

const ORIGIN = 'http://127.0.0.1:3000';
const EMAIL = 'meera.sharma@example.com';
let sequelize: Sequelize;

beforeAll(() => {
  sequelize = testSequelize();
});
beforeEach(() => resetIdentity(sequelize));
afterAll(async () => {
  await resetIdentity(sequelize);
  await sequelize.close();
});

type Setup = {
  app: Express;
  auth: Auth;
  clock: ReturnType<typeof fakeClock>;
  mailer: ReturnType<typeof createFakeMailer>;
  logger: ReturnType<typeof captureLogger>;
  writes: string[];
};

function setup(options: { mailer?: Mailer; rules?: Partial<typeof AUTH_RATE_RULES>; secure?: boolean } = {}): Setup {
  const clock = fakeClock();
  const mailer = createFakeMailer();
  const logger = captureLogger();
  const secure = options.secure ?? false;
  const auth = createAuth({
    sequelize,
    mailer: options.mailer ?? mailer,
    logger,
    sessionSecret: 'test-session-secret-0123456789abcdefghij',
    otpHmacSecret: 'test-otp-hmac-secret-0123456789abcdefghij',
    secureCookies: secure,
    allowedOrigins: [secure ? 'https://lovaura.example' : ORIGIN],
    clock,
    ...(options.rules ? { rules: options.rules } : {}),
  });
  const writes: string[] = [];
  const app = createApp({
    checkDatabase: async () => {},
    logger,
    auth,
    trustProxyHops: secure ? 1 : 0,
    routes: (router) => {
      // Stand-in for a future owner mutation (e.g. saving a draft).
      router.post('/__test/owner-write', requireOwner, (req, res) => {
        writes.push(req.ownerId as string);
        sendData(res, { count: writes.length });
      });
    },
  });
  return { app, auth, clock, mailer, logger, writes };
}

/** A browser: one cookie jar, sends Origin like a real same-origin fetch. */
function browser(app: Express, origin = ORIGIN) {
  const agent = request.agent(app);
  let csrf = '';
  return {
    agent,
    get csrf() {
      return csrf;
    },
    set csrf(v: string) {
      csrf = v;
    },
    async acquireToken() {
      const res = await agent.get('/api/v1/auth/csrf').expect(200);
      csrf = res.body.data.csrfToken;
      return res;
    },
    post(path: string, body?: object, headers: Record<string, string> = {}) {
      const req = agent.post(`/api/v1${path}`).set('Origin', origin).set('X-CSRF-Token', csrf);
      for (const [k, v] of Object.entries(headers)) req.set(k, v);
      return body ? req.send(body) : req;
    },
    get: (path: string) => agent.get(`/api/v1${path}`),
  };
}

async function signIn(s: Setup, b: ReturnType<typeof browser>, email = EMAIL) {
  await b.acquireToken();
  const requested = await b.post('/auth/request-code', { email }).expect(202);
  const { challengeId } = RequestCodeDataSchema.parse(requested.body.data);
  const code = s.mailer.lastCodeFor(email.trim().toLowerCase()) as string;
  const verified = await b.post('/auth/verify-code', { challengeId, code }).expect(200);
  b.csrf = VerifyCodeDataSchema.parse(verified.body.data).csrfToken;
  return { challengeId, code, verified };
}

const sidOf = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('lovaura_sid='))?.split(';')[0];

const errorCode = (res: request.Response) => ApiErrorBodySchema.parse(res.body).error.code;

describe('P07 email sign-in', () => {
  it('signs in with a mailed code, survives a reload, signs out; the old cookie stops working', async () => {
    const s = setup();
    const b = browser(s.app);
    const tokenRes = await b.acquireToken();
    const anonSid = sidOf(tokenRes);
    expect(anonSid).toBeDefined();

    const requested = await b.post('/auth/request-code', { email: '  Meera.Sharma@Example.COM ' }).expect(202);
    expect(Object.keys(requested.body.data).sort()).toEqual(['challengeId', 'expiresInSeconds', 'resendAfterSeconds']);
    expect(s.mailer.sent).toHaveLength(1);
    expect(s.mailer.sent[0]?.to).toBe(EMAIL);
    const code = s.mailer.lastCodeFor(EMAIL) as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(requested.body)).not.toContain(code);

    const oldToken = b.csrf;
    const verified = await b.post('/auth/verify-code', { challengeId: requested.body.data.challengeId, code }).expect(200);
    const data = VerifyCodeDataSchema.parse(verified.body.data);
    expect(data.user.email).toBe(EMAIL);
    expect(data.csrfToken).not.toBe(oldToken); // token refreshed after rotation
    const signedInSid = sidOf(verified);
    expect(signedInSid).toBeDefined();
    expect(signedInSid).not.toBe(anonSid); // session id rotated on sign-in
    b.csrf = data.csrfToken;

    // "Reload": a new request with the same cookie.
    expect((await b.get('/auth/me').expect(200)).body.data.user).toEqual(data.user);

    const logout = await b.post('/auth/logout').expect(204);
    expect(([] as string[]).concat(logout.headers['set-cookie'] ?? []).join()).toMatch(/lovaura_sid=;/);
    expect(errorCode(await b.get('/auth/me').expect(401))).toBe('UNAUTHENTICATED');

    // Replaying the old cookie from another client: revoked server-side.
    const replay = await request(s.app).get('/api/v1/auth/me').set('Cookie', signedInSid as string);
    expect(replay.status).toBe(401);

    // No code anywhere in the logs.
    expect(s.logger.text()).not.toContain(code);
  });

  it('an expired code fails', async () => {
    const s = setup();
    const b = browser(s.app);
    await b.acquireToken();
    const { body } = await b.post('/auth/request-code', { email: EMAIL }).expect(202);
    s.clock.advance(10 * 60 * 1000);
    const res = await b.post('/auth/verify-code', { challengeId: body.data.challengeId, code: s.mailer.lastCodeFor(EMAIL) });
    expect(res.status).toBe(400);
    expect(errorCode(res)).toBe('CODE_EXPIRED');
  });

  it('a wrong code says how many tries are left', async () => {
    const s = setup();
    const b = browser(s.app);
    await b.acquireToken();
    const { body } = await b.post('/auth/request-code', { email: EMAIL }).expect(202);
    const wrong = s.mailer.lastCodeFor(EMAIL) === '000000' ? '111111' : '000000';
    const res = await b.post('/auth/verify-code', { challengeId: body.data.challengeId, code: wrong }).expect(400);
    expect(res.body.error).toMatchObject({ code: 'CODE_INVALID', message: "That code isn't right. 4 tries left." });
  });

  it('resend is throttled for a minute, then invalidates the earlier code', async () => {
    const s = setup();
    const b = browser(s.app);
    await b.acquireToken();
    const first = await b.post('/auth/request-code', { email: EMAIL }).expect(202);
    const firstCode = s.mailer.lastCodeFor(EMAIL);

    const throttled = await b.post('/auth/request-code', { email: 'MEERA.sharma@example.com' }).expect(429);
    expect(errorCode(throttled)).toBe('RATE_LIMITED');
    expect(Number(throttled.headers['retry-after'])).toBeGreaterThan(0);
    expect(s.mailer.sent).toHaveLength(1);

    s.clock.advance(61_000);
    await b.post('/auth/request-code', { email: EMAIL }).expect(202);
    const stale = await b.post('/auth/verify-code', { challengeId: first.body.data.challengeId, code: firstCode });
    expect(errorCode(stale)).toBe('CODE_EXPIRED');
  });

  it('limits verification attempts per IP with shared counters', async () => {
    const s = setup({ rules: { verifyPerIp: { name: 'verify-ip-test', limit: 3, windowMs: 60_000 } } });
    const b = browser(s.app);
    await b.acquireToken();
    const { body } = await b.post('/auth/request-code', { email: EMAIL }).expect(202);
    for (let i = 0; i < 3; i++) await b.post('/auth/verify-code', { challengeId: body.data.challengeId, code: '999999' });
    const res = await b.post('/auth/verify-code', { challengeId: body.data.challengeId, code: '999999' });
    expect(res.status).toBe(429);
    const [row] = await sequelize.query<{ n: number }>("SELECT count(*)::int AS n FROM rate_limit_counters WHERE bucket LIKE 'verify-ip-test:%'", { type: QueryTypes.SELECT });
    expect(row?.n).toBe(1); // one shared bucket, subject stored only as an HMAC
    const buckets = await sequelize.query<{ bucket: string }>('SELECT bucket FROM rate_limit_counters', { type: QueryTypes.SELECT });
    expect(buckets.map((r) => r.bucket).join()).not.toMatch(/127\.0\.0\.1|meera/);
  });

  it('answers every address the same way and validates the email', async () => {
    const s = setup();
    const b = browser(s.app);
    await signIn(s, b, 'existing@example.com');
    const c = browser(s.app);
    await c.acquireToken();
    s.clock.advance(61_000); // past the resend cooldown from the sign-in above
    const known = await c.post('/auth/request-code', { email: 'existing@example.com' });
    s.clock.advance(61_000);
    const unknown = await c.post('/auth/request-code', { email: 'nobody@example.com' });
    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(Object.keys(known.body.data)).toEqual(Object.keys(unknown.body.data));

    const bad = await c.post('/auth/request-code', { email: 'not-an-email' }).expect(422);
    expect(bad.body.error.fields).toEqual([{ path: 'email', message: 'Enter a valid email address.' }]);
  });

  it('mail failure → 503 without leaking the code', async () => {
    const failing: Mailer = { send: () => Promise.reject(Object.assign(new Error('smtp down'), { name: 'SmtpError' })) };
    const s = setup({ mailer: failing });
    const b = browser(s.app);
    await b.acquireToken();
    const res = await b.post('/auth/request-code', { email: EMAIL });
    expect(res.status).toBe(503);
    expect(s.logger.text()).toContain('login code email failed');
    expect(s.logger.text()).not.toContain('smtp down');
  });

  it('two simultaneous verifications with the right code: one session, one user', async () => {
    const s = setup();
    const b = browser(s.app);
    await b.acquireToken();
    const { body } = await b.post('/auth/request-code', { email: EMAIL }).expect(202);
    const code = s.mailer.lastCodeFor(EMAIL);
    const results = await Promise.all([1, 2, 3].map(() => b.post('/auth/verify-code', { challengeId: body.data.challengeId, code })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 400, 400]);
    const [users] = await sequelize.query<{ n: number }>('SELECT count(*)::int AS n FROM users', { type: QueryTypes.SELECT });
    expect(users?.n).toBe(1);
  });
});

describe('P08 session protection', () => {
  it('issues an HttpOnly, SameSite=Lax, host-only cookie with a 7-day lifetime', async () => {
    const s = setup();
    const res = await browser(s.app).acquireToken();
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0] ?? '';
    expect(cookie).toMatch(/^lovaura_sid=/);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; SameSite=Lax/);
    expect(cookie).toMatch(/; Path=\//);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(cookie).not.toMatch(/; Secure/);
    const expires = Date.parse(cookie.match(/Expires=([^;]+)/)?.[1] ?? '');
    expect(Math.round((expires - Date.now()) / 86_400_000)).toBe(7);
  });

  it('on HTTPS behind the trusted proxy the cookie is __Host- and Secure', async () => {
    const s = setup({ secure: true });
    const res = await request(s.app).get('/api/v1/auth/csrf').set('X-Forwarded-Proto', 'https').expect(200);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0] ?? '';
    expect(cookie).toMatch(/^__Host-lovaura_sid=/);
    expect(cookie).toMatch(/; Secure/);
  });

  it('a missing or wrong CSRF token fails, and nothing is written', async () => {
    const s = setup();
    const b = browser(s.app);
    await b.acquireToken();
    b.csrf = '';
    expect(errorCode(await b.post('/auth/request-code', { email: EMAIL }).expect(403))).toBe('CSRF_INVALID');
    b.csrf = 'x'.repeat(43);
    expect(errorCode(await b.post('/auth/request-code', { email: EMAIL }).expect(403))).toBe('CSRF_INVALID');
    // No session at all (cookie never set):
    const fresh = await request(s.app).post('/api/v1/auth/request-code').set('Origin', ORIGIN).send({ email: EMAIL });
    expect(fresh.status).toBe(403);
    expect(s.mailer.sent).toHaveLength(0);
    const [n] = await sequelize.query<{ n: number }>('SELECT count(*)::int AS n FROM login_challenges', { type: QueryTypes.SELECT });
    expect(n?.n).toBe(0);
  });

  it('a wrong or missing Origin fails even with a valid token; Referer is accepted as a fallback', async () => {
    const s = setup();
    const evil = browser(s.app, 'https://evil.example');
    await evil.acquireToken();
    expect(errorCode(await evil.post('/auth/request-code', { email: EMAIL }).expect(403))).toBe('CSRF_INVALID');

    const b = browser(s.app);
    await b.acquireToken();
    const noOrigin = await b.agent.post('/api/v1/auth/request-code').set('X-CSRF-Token', b.csrf).send({ email: EMAIL });
    expect(noOrigin.status).toBe(403);
    const viaReferer = await b.agent
      .post('/api/v1/auth/request-code')
      .set('X-CSRF-Token', b.csrf)
      .set('Referer', `${ORIGIN}/sign-in`)
      .send({ email: EMAIL });
    expect(viaReferer.status).toBe(202);
  });

  it('a fresh browser acquires a token, signs in and mutates after rotation; the pre-rotation token is dead', async () => {
    const s = setup();
    const b = browser(s.app);
    await b.acquireToken();
    const preRotation = b.csrf;
    await signIn(s, b);
    expect((await b.post('/__test/owner-write', {}).expect(200)).body.data.count).toBe(1);

    const stale = await b.post('/__test/owner-write', {}, { 'X-CSRF-Token': preRotation });
    expect(stale.status).toBe(403);
    expect(s.writes).toHaveLength(1); // the rejected request wrote nothing

    // The client recovers by fetching the current token and retrying once: exactly one more write.
    await b.acquireToken();
    await b.post('/__test/owner-write', {}).expect(200);
    expect(s.writes).toHaveLength(2);
  });

  it('owner routes need a signed-in session; a revoked session fails', async () => {
    const s = setup();
    const anon = browser(s.app);
    await anon.acquireToken();
    expect(errorCode(await anon.post('/__test/owner-write', {}).expect(401))).toBe('UNAUTHENTICATED');

    const b = browser(s.app);
    const { verified } = await signIn(s, b);
    await s.auth.store.revokeUser(verified.body.data.user.id); // "sign out everywhere"
    expect((await b.get('/auth/me')).status).toBe(401);
    expect((await b.post('/__test/owner-write', {})).status).toBe(403); // the session (and its token) are gone
    expect(s.writes).toHaveLength(0);
  });

  it('a signed-in session ends 7 days after sign-in even if used daily', async () => {
    const s = setup();
    const b = browser(s.app);
    await signIn(s, b);
    for (let day = 1; day < 7; day++) {
      s.clock.advance(86_400_000);
      expect((await b.get('/auth/me')).status).toBe(200);
    }
    s.clock.advance(86_400_000);
    expect((await b.get('/auth/me')).status).toBe(401);
  });

  it('logout and verify retries never duplicate anything', async () => {
    const s = setup();
    const b = browser(s.app);
    const { challengeId, code } = await signIn(s, b);
    expect((await b.post('/auth/verify-code', { challengeId, code })).status).toBe(400); // replay
    await b.post('/auth/logout').expect(204);
    await b.acquireToken();
    await b.post('/auth/logout').expect(204); // second logout is fine
    const [users] = await sequelize.query<{ n: number }>('SELECT count(*)::int AS n FROM users', { type: QueryTypes.SELECT });
    expect(users?.n).toBe(1);
  });

  it('the webhook path is exact and exempt from session and CSRF', async () => {
    const s = setup();
    const hook = await request(s.app).post('/api/v1/webhooks/razorpay').set('Content-Type', 'application/json').send('{"event":"x"}');
    expect(hook.status).toBe(503); // reserved: not rejected by CSRF, intake comes in P42
    expect(hook.headers['set-cookie']).toBeUndefined();
    const near = await request(s.app).post('/api/v1/webhooks/razorpay/extra').send({});
    expect(near.status).toBe(403);
  });

  it('health checks ignore sessions entirely', async () => {
    const s = setup();
    const res = await request(s.app).get('/api/v1/health/live').set('Cookie', 'lovaura_sid=s%3Agarbage.sig');
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
