import { z } from 'zod';

/** Every API path in the product is relative to this base. */
export const API_BASE_PATH = '/api/v1';

export const HealthLiveSchema = z.object({
  data: z.object({
    status: z.literal('ok'),
    service: z.literal('api'),
  }),
});

export type HealthLive = z.infer<typeof HealthLiveSchema>;
