import { z } from 'zod';
import { dataEnvelope } from './http.js';

/** Every API path in the product is relative to this base. */
export const API_BASE_PATH = '/api/v1';

export const HealthLiveDataSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('api'),
});
export const HealthLiveSchema = dataEnvelope(HealthLiveDataSchema);
export type HealthLive = z.infer<typeof HealthLiveSchema>;

/** 200 from GET /health/ready: every dependency answered within its bound. A failure is a 503 NOT_READY error. */
export const HealthReadyDataSchema = z.object({
  status: z.literal('ready'),
  checks: z.object({ database: z.literal('ok') }),
});
export const HealthReadySchema = dataEnvelope(HealthReadyDataSchema);
export type HealthReady = z.infer<typeof HealthReadySchema>;
