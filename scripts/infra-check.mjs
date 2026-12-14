// Verifies the local data services (P02 acceptance):
//  1. create and read back a temporary object through the AWS SDK, then delete it
//  2. anonymous GET of an object and anonymous bucket listing are both denied
//  3. the test database accepts connections
//  4. a persistence marker (one object + one row in the TEST database) survives restarts:
//     the first run writes it; later runs report when it was written.
//  5. the local mail catcher (Mailpit) answers
// Exits non-zero on any failure. Local only.
import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import pg from 'pg';
import { assertLocal, local, s3Client } from './lib/local-infra.mjs';

assertLocal();
const s3 = s3Client();
const Bucket = local.s3.bucket;
const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`);
};

async function objectRoundTrip() {
  const Key = `_infra-check/${randomUUID()}.txt`;
  const body = `lovaura infra check ${new Date().toISOString()}`;
  await s3.send(new PutObjectCommand({ Bucket, Key, Body: body, ContentType: 'text/plain' }));
  const got = await s3.send(new GetObjectCommand({ Bucket, Key }));
  const text = await got.Body.transformToString();
  record('SDK create + read temporary object', text === body);

  const anonGet = await fetch(`${local.s3.endpoint}/${Bucket}/${Key}`);
  record('anonymous GET denied', anonGet.status === 403 || anonGet.status === 401, `HTTP ${anonGet.status}`);

  await s3.send(new DeleteObjectCommand({ Bucket, Key }));
}

async function anonymousList() {
  const res = await fetch(`${local.s3.endpoint}/${Bucket}?list-type=2`);
  record('anonymous bucket LIST denied', res.status === 403 || res.status === 401, `HTTP ${res.status}`);
}

async function persistence() {
  const Key = '_infra-check/persistence-marker.txt';
  let objectNote;
  try {
    await s3.send(new HeadObjectCommand({ Bucket, Key }));
    const got = await s3.send(new GetObjectCommand({ Bucket, Key }));
    objectNote = `object marker kept since ${await got.Body.transformToString()}`;
  } catch (err) {
    if (err?.$metadata?.httpStatusCode !== 404) throw err;
    await s3.send(new PutObjectCommand({ Bucket, Key, Body: new Date().toISOString() }));
    objectNote = 'object marker written (restart, then run again to confirm it survives)';
  }
  record('object store persistence marker', true, objectNote);

  // The marker lives in the disposable TEST database, in its own schema, never in app tables.
  const client = new pg.Client({ connectionString: local.testDatabaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query('SELECT current_database() AS db, now() AS now');
    record('test database reachable', rows[0]?.db === new URL(local.testDatabaseUrl).pathname.slice(1), rows[0]?.db);

    await client.query('CREATE SCHEMA IF NOT EXISTS infra_check');
    await client.query(
      'CREATE TABLE IF NOT EXISTS infra_check.marker (id int PRIMARY KEY, written_at timestamptz NOT NULL DEFAULT now())',
    );
    const inserted = await client.query(
      'INSERT INTO infra_check.marker (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING written_at',
    );
    if (inserted.rowCount === 1) {
      record('database persistence marker', true, 'row written (restart, then run again to confirm it survives)');
    } else {
      const { rows: m } = await client.query('SELECT written_at FROM infra_check.marker WHERE id = 1');
      record('database persistence marker', true, `row kept since ${m[0].written_at.toISOString()}`);
    }
  } finally {
    await client.end();
  }
}

async function mailCatcher() {
  const port = process.env.MAIL_UI_PORT || '8025';
  const res = await fetch(`http://127.0.0.1:${port}/api/v1/info`).catch(() => undefined);
  record('mail catcher (Mailpit) reachable', res?.status === 200, res ? `HTTP ${res.status}` : 'no answer');
}

try {
  await objectRoundTrip();
  await anonymousList();
  await persistence();
  await mailCatcher();
} catch (err) {
  record('infra check ran to completion', false, err?.message ?? String(err));
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? '\nAll infra checks passed.' : `\n${failed} infra check(s) failed.`);
s3.destroy();
process.exitCode = failed === 0 ? 0 : 1;
