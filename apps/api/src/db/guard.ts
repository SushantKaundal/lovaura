const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export class UnsafeDatabaseError extends Error {
  constructor(reason: string) {
    super(`Refusing to run against this database: ${reason}`);
    this.name = 'UnsafeDatabaseError';
  }
}

export function databaseNameOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

/**
 * Destructive commands (rollback, test resets) may only touch the isolated local test database: the
 * configured TEST_DATABASE_URL, on a loopback host, named *_test, different from DATABASE_URL, never in
 * production. Messages name the rule that failed but never print a URL (it may contain a password).
 */
export function assertIsolatedTestDatabase(input: {
  target: string | undefined;
  testDatabaseUrl: string | undefined;
  databaseUrl: string | undefined;
  nodeEnv: string | undefined;
}): void {
  const { target, testDatabaseUrl, databaseUrl, nodeEnv } = input;
  if (nodeEnv === 'production') throw new UnsafeDatabaseError('NODE_ENV is production');
  if (!testDatabaseUrl) throw new UnsafeDatabaseError('TEST_DATABASE_URL is not set');
  if (!target || target !== testDatabaseUrl) throw new UnsafeDatabaseError('the target is not TEST_DATABASE_URL');
  const url = new URL(target);
  if (!LOOPBACK_HOSTS.has(url.hostname)) throw new UnsafeDatabaseError('TEST_DATABASE_URL is not on a loopback host');
  if (!databaseNameOf(target).endsWith('_test'))
    throw new UnsafeDatabaseError('the TEST_DATABASE_URL database name must end with _test');
  if (databaseUrl && databaseNameOf(databaseUrl) === databaseNameOf(target) && new URL(databaseUrl).host === url.host)
    throw new UnsafeDatabaseError('TEST_DATABASE_URL points at the same database as DATABASE_URL');
}
