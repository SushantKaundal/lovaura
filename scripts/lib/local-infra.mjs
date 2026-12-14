// Shared settings for the local infrastructure scripts.
// Values come from .env when present, otherwise from the same development defaults as compose.yaml.
// Local development only: never point these scripts at staging or production.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S3Client } from '@aws-sdk/client-s3';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const envFile = join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name, fallback) => {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
};

const pgUser = env('POSTGRES_USER', 'lovaura');
const pgPassword = env('POSTGRES_PASSWORD', 'lovaura_dev_only');
const pgPort = env('POSTGRES_PORT', '55432');

export const local = {
  databaseUrl: env('DATABASE_URL', `postgres://${pgUser}:${pgPassword}@127.0.0.1:${pgPort}/lovaura_dev`),
  testDatabaseUrl: env('TEST_DATABASE_URL', `postgres://${pgUser}:${pgPassword}@127.0.0.1:${pgPort}/lovaura_test`),
  s3: {
    region: env('S3_REGION', 'us-east-1'),
    bucket: env('S3_BUCKET', 'lovaura-dev'),
    endpoint: env('S3_ENDPOINT', `http://127.0.0.1:${env('S3_PORT', '8333')}`),
    accessKeyId: env('S3_ACCESS_KEY_ID', 'lovaura_dev_key'),
    secretAccessKey: env('S3_SECRET_ACCESS_KEY', 'lovaura_dev_secret_only'),
  },
};

/** Refuse to run against anything but this machine. */
export function assertLocal() {
  const hosts = [new URL(local.databaseUrl).hostname, new URL(local.testDatabaseUrl).hostname, new URL(local.s3.endpoint).hostname];
  const bad = hosts.filter((h) => !['127.0.0.1', 'localhost', '::1'].includes(h));
  if (bad.length > 0) {
    throw new Error(`Local infra scripts only run against localhost. Refusing host(s): ${bad.join(', ')}`);
  }
  if (local.databaseUrl === local.testDatabaseUrl) {
    throw new Error('DATABASE_URL and TEST_DATABASE_URL must point to different databases.');
  }
}

export function s3Client() {
  return new S3Client({
    region: local.s3.region,
    endpoint: local.s3.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: local.s3.accessKeyId, secretAccessKey: local.s3.secretAccessKey },
  });
}

export function databaseName(url) {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

/** Same connection, but to the server's maintenance database (for CREATE DATABASE). */
export function maintenanceUrl(url) {
  const u = new URL(url);
  u.pathname = '/postgres';
  return u.toString();
}
