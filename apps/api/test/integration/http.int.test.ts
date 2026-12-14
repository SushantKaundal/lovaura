import type { Sequelize } from 'sequelize';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApiErrorBodySchema, HealthReadySchema } from '@lovaura/contracts';
import { createApp } from '../../src/app.js';
import { probeDatabase } from '../../src/db/sequelize.js';
import { captureLogger } from '../support.js';
import { testSequelize } from './helpers.js';

let sequelize: Sequelize;
beforeAll(() => {
  sequelize = testSequelize();
});
afterAll(async () => {
  await sequelize.close();
});

describe('API over HTTP with the real test database', () => {
  it('readiness probes the database and returns the contract body', async () => {
    const logger = captureLogger();
    const app = createApp({ checkDatabase: () => probeDatabase(sequelize), logger });
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(HealthReadySchema.parse(res.body).data.checks.database).toBe('ok');
    expect(logger.text()).toContain('"path":"/api/v1/health/ready"');
  });

  it('errors keep the envelope end to end', async () => {
    const app = createApp({ checkDatabase: () => probeDatabase(sequelize), logger: captureLogger() });
    const res = await request(app).get('/api/v1/missing');
    expect(res.status).toBe(404);
    expect(ApiErrorBodySchema.parse(res.body).error.requestId).toBe(res.headers['x-request-id']);
  });
});
