import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/**
 * API configuration, validated once at startup. Server-only: the web app must never import this
 * module, and none of these values may be exposed through NEXT_PUBLIC_* variables.
 */

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.url().optional());
const booleanFlag = z.preprocess(
  emptyToUndefined,
  z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
);

const postgresUrl = z
  .url({ message: 'must be a postgres:// URL' })
  .refine((v) => /^postgres(ql)?:\/\//.test(v), { message: 'must start with postgres:// or postgresql://' });

const EnvSchema = z
  .object({
    NODE_ENV: z.preprocess(emptyToUndefined, z.enum(['development', 'test', 'production']).default('development')),
    PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).default(3900)),
    HOST: z.preprocess(emptyToUndefined, z.string().default('127.0.0.1')),
    LOG_LEVEL: z.preprocess(emptyToUndefined, z.enum(['debug', 'info', 'warn', 'error']).default('info')),
    APP_ORIGIN: optionalUrl,
    INTERNAL_API_URL: optionalUrl,
    TRUST_PROXY_HOPS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(10).default(0)),

    DATABASE_URL: z.preprocess(emptyToUndefined, postgresUrl.optional()),
    TEST_DATABASE_URL: z.preprocess(emptyToUndefined, postgresUrl.optional()),

    S3_REGION: z.preprocess(emptyToUndefined, z.string().default('us-east-1')),
    S3_BUCKET: optionalString,
    S3_ENDPOINT: optionalUrl,
    S3_PUBLIC_UPLOAD_ENDPOINT: optionalUrl,
    S3_FORCE_PATH_STYLE: booleanFlag,
    S3_ACCESS_KEY_ID: optionalString,
    S3_SECRET_ACCESS_KEY: optionalString,

    SESSION_SECRET: optionalString,
    OTP_HMAC_SECRET: optionalString,
    SMTP_HOST: optionalString,
    SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).optional()),
    SMTP_USER: optionalString,
    SMTP_PASS: optionalString,
    MAIL_FROM: optionalString,
  })
  .superRefine((env, ctx) => {
    for (const key of ['SESSION_SECRET', 'OTP_HMAC_SECRET'] as const) {
      const value = env[key];
      if (!value) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'is required (generate one: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64url\'))")' });
      } else if (value.length < 32) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'must be at least 32 characters' });
      }
    }
    if (env.SESSION_SECRET && env.SESSION_SECRET === env.OTP_HMAC_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['OTP_HMAC_SECRET'], message: 'must differ from SESSION_SECRET' });
    }
    if ((env.SMTP_USER === undefined) !== (env.SMTP_PASS === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['SMTP_PASS'], message: 'SMTP_USER and SMTP_PASS must be set together' });
    }
    if (!env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'is required (local example: postgres://lovaura:<password>@127.0.0.1:55432/lovaura_dev)',
      });
    }
    if (!env.S3_BUCKET) {
      ctx.addIssue({ code: 'custom', path: ['S3_BUCKET'], message: 'is required (local example: lovaura-dev)' });
    }
    if (env.TEST_DATABASE_URL && env.DATABASE_URL && sameDatabase(env.TEST_DATABASE_URL, env.DATABASE_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TEST_DATABASE_URL'],
        message: 'must point to a different database than DATABASE_URL',
      });
    }
    if (env.NODE_ENV === 'production') {
      if (!env.APP_ORIGIN) ctx.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'is required in production' });
      else if (!env.APP_ORIGIN.startsWith('https://'))
        ctx.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'must be https:// in production' });
      if (env.S3_ENDPOINT || env.S3_FORCE_PATH_STYLE)
        ctx.addIssue({ code: 'custom', path: ['S3_ENDPOINT'], message: 'local S3 settings are not allowed in production' });
      for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'] as const) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'is required in production (authenticated SMTP)' });
      }
      if (env.SMTP_HOST && ['127.0.0.1', 'localhost', '::1'].includes(env.SMTP_HOST))
        ctx.addIssue({ code: 'custom', path: ['SMTP_HOST'], message: 'a local mail catcher is not allowed in production' });
    }
    const hasKey = Boolean(env.S3_ACCESS_KEY_ID);
    const hasSecret = Boolean(env.S3_SECRET_ACCESS_KEY);
    if (hasKey !== hasSecret) {
      ctx.addIssue({
        code: 'custom',
        path: [hasKey ? 'S3_SECRET_ACCESS_KEY' : 'S3_ACCESS_KEY_ID'],
        message: 'S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together (or both left blank to use an instance role)',
      });
    }
  });

function sameDatabase(a: string, b: string): boolean {
  const ua = new URL(a);
  const ub = new URL(b);
  return ua.hostname === ub.hostname && (ua.port || '5432') === (ub.port || '5432') && ua.pathname === ub.pathname;
}

export type ApiConfig = {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  appOrigin: string;
  internalApiUrl: string | undefined;
  trustProxyHops: number;
  databaseUrl: string;
  testDatabaseUrl: string | undefined;
  s3: {
    region: string;
    bucket: string;
    endpoint: string | undefined;
    publicUploadEndpoint: string | undefined;
    forcePathStyle: boolean;
    credentials: { accessKeyId: string; secretAccessKey: string } | undefined;
  };
  sessionSecret: string;
  otpHmacSecret: string;
  /** Cookies get Secure (and the __Host- prefix) when the public origin is HTTPS. */
  secureCookies: boolean;
  /** Origins allowed to send unsafe (state-changing) browser requests. */
  allowedOrigins: string[];
  mail: {
    from: string;
    smtp: { host: string; port: number; auth: { user: string; pass: string } | undefined };
  };
};

/** APP_ORIGIN, plus its localhost/127.0.0.1 twin outside production (dev servers are reached both ways). */
export function allowedOriginsFor(appOrigin: string, nodeEnv: ApiConfig['nodeEnv']): string[] {
  const origin = new URL(appOrigin).origin;
  if (nodeEnv === 'production') return [origin];
  const twin = new URL(origin);
  if (twin.hostname === 'localhost') twin.hostname = '127.0.0.1';
  else if (twin.hostname === '127.0.0.1') twin.hostname = 'localhost';
  return [...new Set([origin, twin.origin])];
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid API configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

/** Pure: validates an environment object. Error messages name variables but never echo their values. */
export function loadConfig(env: Record<string, string | undefined>): ApiConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => {
      const key = i.path.join('.') || '(environment)';
      const message = i.code === 'custom' ? i.message : `is invalid (${i.message})`;
      return `${key} ${message}`;
    });
    throw new ConfigError([...new Set(problems)]);
  }
  const e = parsed.data;
  const appOrigin = e.APP_ORIGIN ?? 'http://localhost:3000';
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    logLevel: e.LOG_LEVEL,
    appOrigin,
    internalApiUrl: e.INTERNAL_API_URL,
    trustProxyHops: e.TRUST_PROXY_HOPS,
    databaseUrl: e.DATABASE_URL as string,
    testDatabaseUrl: e.TEST_DATABASE_URL,
    s3: {
      region: e.S3_REGION,
      bucket: e.S3_BUCKET as string,
      endpoint: e.S3_ENDPOINT,
      publicUploadEndpoint: e.S3_PUBLIC_UPLOAD_ENDPOINT,
      forcePathStyle: e.S3_FORCE_PATH_STYLE,
      credentials:
        e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY
          ? { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY }
          : undefined,
    },
    sessionSecret: e.SESSION_SECRET as string,
    otpHmacSecret: e.OTP_HMAC_SECRET as string,
    secureCookies: appOrigin.startsWith('https://'),
    allowedOrigins: allowedOriginsFor(appOrigin, e.NODE_ENV),
    mail: {
      from: e.MAIL_FROM ?? 'Lovaura <no-reply@lovaura.local>',
      smtp: {
        host: e.SMTP_HOST ?? '127.0.0.1',
        port: e.SMTP_PORT ?? 1025,
        auth: e.SMTP_USER && e.SMTP_PASS ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
      },
    },
  };
}

export type DatabaseConfig = {
  nodeEnv: 'development' | 'test' | 'production';
  databaseUrl: string | undefined;
  testDatabaseUrl: string | undefined;
};

const DatabaseEnvSchema = z
  .object({
    NODE_ENV: z.preprocess(emptyToUndefined, z.enum(['development', 'test', 'production']).default('development')),
    DATABASE_URL: z.preprocess(emptyToUndefined, postgresUrl.optional()),
    TEST_DATABASE_URL: z.preprocess(emptyToUndefined, postgresUrl.optional()),
  })
  .superRefine((env, ctx) => {
    if (env.TEST_DATABASE_URL && env.DATABASE_URL && sameDatabase(env.TEST_DATABASE_URL, env.DATABASE_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TEST_DATABASE_URL'],
        message: 'must point to a different database than DATABASE_URL',
      });
    }
  });

/**
 * Database-only settings for the migration CLI and test tooling, which must not require S3 settings.
 * Each command checks that the URL it needs is present.
 */
export function loadDatabaseConfig(env: Record<string, string | undefined>): DatabaseConfig {
  const parsed = DatabaseEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError([
      ...new Set(
        parsed.error.issues.map((i) => {
          const key = i.path.join('.') || '(environment)';
          return `${key} ${i.code === 'custom' ? i.message : `is invalid (${i.message})`}`;
        }),
      ),
    ]);
  }
  return {
    nodeEnv: parsed.data.NODE_ENV,
    databaseUrl: parsed.data.DATABASE_URL,
    testDatabaseUrl: parsed.data.TEST_DATABASE_URL,
  };
}

/** Outside production, read the repository-root .env file if present. Real environment variables win. */
export function loadDotEnvForDevelopment(): void {
  if (process.env.NODE_ENV === 'production') return;
  // src/config and dist/config are both four levels below the repository root.
  const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}
