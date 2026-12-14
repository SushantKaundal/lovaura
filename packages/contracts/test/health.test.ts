import { describe, expect, it } from 'vitest';
import { API_BASE_PATH, HealthLiveSchema } from '../src/index.js';

describe('health contract', () => {
  it('uses the versioned API base path', () => {
    expect(API_BASE_PATH).toBe('/api/v1');
  });

  it('accepts a valid liveness body', () => {
    expect(HealthLiveSchema.parse({ data: { status: 'ok', service: 'api' } })).toEqual({
      data: { status: 'ok', service: 'api' },
    });
  });

  it('rejects an unexpected status', () => {
    expect(HealthLiveSchema.safeParse({ data: { status: 'down', service: 'api' } }).success).toBe(false);
  });
});
