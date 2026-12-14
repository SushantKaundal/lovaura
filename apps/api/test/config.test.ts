import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config/index.js';

const SECRET = 'sup3r-s3cret-canary';
const valid = {
  DATABASE_URL: `postgres://lovaura:${SECRET}@127.0.0.1:55432/lovaura_dev`,
  TEST_DATABASE_URL: `postgres://lovaura:${SECRET}@127.0.0.1:55432/lovaura_test`,
  S3_BUCKET: 'lovaura-dev',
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
});
