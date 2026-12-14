import { describe, expect, it } from 'vitest';
import { assertIsolatedTestDatabase, UnsafeDatabaseError } from '../src/db/guard.js';
import { assertValidMigrationList, type MigrationDefinition } from '../src/db/migrator.js';
import { migrations } from '../src/db/migrations/index.js';

const SECRET = 'pw-canary-123';
const dev = `postgres://u:${SECRET}@127.0.0.1:55432/lovaura_dev`;
const test = `postgres://u:${SECRET}@127.0.0.1:55432/lovaura_test`;
const ok = { target: test, testDatabaseUrl: test, databaseUrl: dev, nodeEnv: 'development' };

function reason(input: Parameters<typeof assertIsolatedTestDatabase>[0]): string {
  try {
    assertIsolatedTestDatabase(input);
  } catch (err) {
    expect(err).toBeInstanceOf(UnsafeDatabaseError);
    expect((err as Error).message).not.toContain(SECRET);
    return (err as Error).message;
  }
  throw new Error('expected the guard to refuse');
}

describe('test-database guard', () => {
  it('accepts the isolated local test database', () => {
    expect(() => assertIsolatedTestDatabase(ok)).not.toThrow();
  });

  it('refuses production, a missing test URL, or a target that is not the test URL', () => {
    expect(reason({ ...ok, nodeEnv: 'production' })).toMatch(/production/);
    expect(reason({ ...ok, testDatabaseUrl: undefined })).toMatch(/not set/);
    expect(reason({ ...ok, target: dev })).toMatch(/not TEST_DATABASE_URL/);
  });

  it('refuses a remote host or a name without the _test suffix', () => {
    const remote = `postgres://u:${SECRET}@db.example.com:5432/lovaura_test`;
    expect(reason({ ...ok, target: remote, testDatabaseUrl: remote })).toMatch(/loopback/);
    const named = `postgres://u:${SECRET}@127.0.0.1:55432/lovaura_dev2`;
    expect(reason({ ...ok, target: named, testDatabaseUrl: named })).toMatch(/_test/);
  });

  it('refuses when DATABASE_URL is the same database', () => {
    expect(reason({ ...ok, databaseUrl: test })).toMatch(/same database/);
  });
});

describe('migration list', () => {
  const noop = async () => {};
  const m = (name: string): MigrationDefinition => ({ name, up: noop, down: noop });

  it('the reviewed list is valid', () => {
    expect(() => assertValidMigrationList(migrations)).not.toThrow();
  });

  it('rejects bad names, duplicates and out-of-order entries', () => {
    expect(() => assertValidMigrationList([m('init')])).toThrow(/must look like/);
    expect(() => assertValidMigrationList([m('0001-a'), m('0001-a')])).toThrow(/Duplicate/);
    expect(() => assertValidMigrationList([m('0002-b'), m('0001-a')])).toThrow(/out of order/);
  });
});
