'use client';

import { HealthReadyDataSchema } from '@lovaura/contracts';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

type Status = 'checking' | 'ready' | 'not-ready' | 'unreachable';

const LABELS: Record<Status, string> = {
  checking: 'Checking the service…',
  ready: 'Service ready',
  'not-ready': 'Service starting up (database unavailable)',
  unreachable: 'Service unreachable',
};

/** Development aid on the placeholder page: proves browser → same-origin /api/v1 → API → database. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    const controller = new AbortController();
    void api.get('/health/ready', HealthReadyDataSchema, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) setStatus('ready');
      else setStatus(result.error.code === 'NOT_READY' ? 'not-ready' : 'unreachable');
    });
    return () => controller.abort();
  }, []);

  return (
    <p className="text-xs opacity-60" role="status" data-testid="api-status" data-status={status}>
      {LABELS[status]}
    </p>
  );
}
