// Idempotent local setup: ensure the private bucket and the dev and test databases exist.
// Safe to run any number of times. Never deletes anything.
import { CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import pg from 'pg';
import { assertLocal, databaseName, local, maintenanceUrl, s3Client } from './lib/local-infra.mjs';

assertLocal();

async function ensureDatabase(url) {
  const name = databaseName(url);
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`Unexpected database name "${name}"`);
  const client = new pg.Client({ connectionString: maintenanceUrl(url) });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE "${name}"`);
      console.log(`[infra] created database ${name}`);
    } else {
      console.log(`[infra] database ${name} already exists`);
    }
  } finally {
    await client.end();
  }
}

async function ensureBucket() {
  const s3 = s3Client();
  const Bucket = local.s3.bucket;
  try {
    await s3.send(new HeadBucketCommand({ Bucket }));
    console.log(`[infra] bucket ${Bucket} already exists`);
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    if (status !== 404 && err?.name !== 'NotFound' && err?.name !== 'NoSuchBucket') throw err;
    try {
      await s3.send(new CreateBucketCommand({ Bucket }));
      console.log(`[infra] created private bucket ${Bucket}`);
    } catch (createErr) {
      if (createErr?.name === 'BucketAlreadyOwnedByYou' || createErr?.name === 'BucketAlreadyExists') {
        console.log(`[infra] bucket ${Bucket} already exists`);
      } else {
        throw createErr;
      }
    }
  }
}

try {
  await ensureDatabase(local.databaseUrl);
  await ensureDatabase(local.testDatabaseUrl);
  await ensureBucket();
  console.log('[infra] ready');
} catch (err) {
  console.error(`[infra] ERROR: ${err?.message ?? err}`);
  console.error('[infra] Is Docker Desktop running? Try: npm run infra:up');
  process.exitCode = 1;
}
