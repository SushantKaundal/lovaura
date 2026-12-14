import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config/index.js';

const SECRET = 'sup3r-s3cret-canary';
const valid = {
  DATABASE_URL: `postgres://lovaura:${SECRET}@127.0.0.1:55432/lovaura_dev`,
  TEST_DATABASE_URL: `postgres://lovaura:${SECRET}@127.0.0.1:55432/lovaura_test`,
  S3_BUCKET: 'lovaura-dev',
  SESSION_SECRET: `session-${SECRET}-0123456789abcdef`,
  OTP_HMAC_SECRET: `otp-${SECRET}-0123456789abcdef0`,
};

function problemsOf(env: Record<string, string | undefined>): string[] {
  try {
    loadConfig(env);
  } catch (err) {
    expect(err).toBeInstanceOf(ConfigError);
    return (err as ConfigError).problems;
  }
  throw new Error('expected loadConfig to throw');
}

describe('API configuration', () => {
  it('applies development defaults to a minimal valid environment', () => {
    const c = loadConfig(valid);
    expect(c).toMatchObject({ nodeEnv: 'development', port: 3900, host: '127.0.0.1', trustProxyHops: 0 });
    expect(c.appOrigin).toBe('http://localhost:3000');
    expect(c.s3).toMatchObject({ bucket: 'lovaura-dev', region: 'us-east-1', forcePathStyle: false, credentials: undefined });
  });

  it('fails clearly when DATABASE_URL is absent', () => {
    const problems = problemsOf({ S3_BUCKET: 'lovaura-dev' });
    expect(problems.some((p) => p.startsWith('DATABASE_URL is required'))).toBe(true);
  });

  it('treats a blank DATABASE_URL (as copied from .env.example) as absent', () => {
    expect(problemsOf({ ...valid, DATABASE_URL: '' }).some((p) => p.startsWith('DATABASE_URL is required'))).toBe(true);
  });

  it('rejects a non-postgres DATABASE_URL', () => {
    expect(problemsOf({ ...valid, DATABASE_URL: 'mysql://x@localhost/db' }).join('\n')).toMatch(/DATABASE_URL/);
  });

  it('refuses a TEST_DATABASE_URL that is the same database as DATABASE_URL', () => {
    const problems = problemsOf({ ...valid, TEST_DATABASE_URL: valid.DATABASE_URL });
    expect(problems.join('\n')).toMatch(/TEST_DATABASE_URL must point to a different database/);
  });

  it('never echoes secret values in error messages', () => {
    const err = (() => {
      try {
        loadConfig({ ...valid, TEST_DATABASE_URL: valid.DATABASE_URL, PORT: 'abc' });
      } catch (e) {
        return e as Error;
      }
      throw new Error('expected failure');
    })();
    expect(err.message).not.toContain(SECRET);
  });

  it('requires S3 key and secret together', () => {
    expect(problemsOf({ ...valid, S3_ACCESS_KEY_ID: 'k' }).join('\n')).toMatch(/S3_SECRET_ACCESS_KEY/);
    expect(loadConfig({ ...valid, S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's' }).s3.credentials).toEqual({
      accessKeyId: 'k',
      secretAccessKey: 's',
    });
  });

  it('parses local S3 path-style flag', () => {
    expect(loadConfig({ ...valid, S3_FORCE_PATH_STYLE: 'true' }).s3.forcePathStyle).toBe(true);
  });

  it('enforces production safety rules', () => {
    const problems = problemsOf({
      ...valid,
      NODE_ENV: 'production',
      APP_ORIGIN: 'http://example.test',
      S3_ENDPOINT: 'http://127.0.0.1:8333',
    });
    expect(problems.join('\n')).toMatch(/APP_ORIGIN must be https/);
    expect(problems.join('\n')).toMatch(/local S3 settings are not allowed in production/);
  });

  it('requires strong, distinct session and OTP secrets', () => {
    const missing = problemsOf({ ...valid, SESSION_SECRET: '', OTP_HMAC_SECRET: undefined }).join('\n');
    expect(missing).toMatch(/SESSION_SECRET is required/);
    expect(missing).toMatch(/OTP_HMAC_SECRET is required/);
    expect(problemsOf({ ...valid, SESSION_SECRET: 'short' }).join('\n')).toMatch(/at least 32/);
    expect(problemsOf({ ...valid, OTP_HMAC_SECRET: valid.SESSION_SECRET }).join('\n')).toMatch(/must differ/);
    expect(problemsOf({ ...valid, SESSION_SECRET: 'short' }).join('\n')).not.toContain('short');
  });

  it('defaults mail to the local catcher and derives cookie and origin settings', () => {
    const c = loadConfig(valid);
    expect(c.mail.smtp).toEqual({ host: '127.0.0.1', port: 1025, auth: undefined });
    expect(c.secureCookies).toBe(false);
    expect(c.allowedOrigins).toEqual(['http://localhost:3000', 'http://127.0.0.1:3000']);
    expect(problemsOf({ ...valid, SMTP_USER: 'u' }).join('\n')).toMatch(/SMTP_USER and SMTP_PASS/);
  });

  it('production needs authenticated, non-local SMTP and allows only APP_ORIGIN', () => {
    const base = { ...valid, NODE_ENV: 'production', APP_ORIGIN: 'https://lovaura.example' };
    const problems = problemsOf({ ...base, SMTP_HOST: '127.0.0.1' }).join('\n');
    expect(problems).toMatch(/SMTP_USER is required in production/);
    expect(problems).toMatch(/local mail catcher is not allowed/);
    const ok = loadConfig({ ...base, SMTP_HOST: 'smtp.example', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_FROM: 'Lovaura <a@b.c>' });
    expect(ok.secureCookies).toBe(true);
    expect(ok.allowedOrigins).toEqual(['https://lovaura.example']);
  });
});
