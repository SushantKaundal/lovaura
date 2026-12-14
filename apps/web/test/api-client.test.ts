import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { api, apiRequest, apiUrl, setCsrfToken } from '../lib/api-client';

const Item = z.object({ id: z.string() });

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-request-id': 'rid-1', ...headers },
  });
}

function fetchReturning(res: Response | Error) {
  return vi.fn<typeof fetch>(async () => {
    if (res instanceof Error) throw res;
    return res;
  });
}

describe('apiUrl', () => {
  it('prefixes the versioned base path', () => {
    expect(apiUrl('/health/ready')).toBe('/api/v1/health/ready');
  });

  it('refuses absolute, protocol-relative or malformed paths (same-origin only)', () => {
    for (const bad of ['https://evil.example/x', '//evil.example/x', 'health', '/a\\b', '/x?u=http://y']) {
      expect(() => apiUrl(bad)).toThrow();
    }
  });
});

describe('apiRequest', () => {
  // A token is already known, so these tests see only the request under test.
  beforeEach(() => setCsrfToken('preset-token-0123456789abcdef'));

  it('returns typed data and meta on success, sending JSON same-origin', async () => {
    const fetchImpl = fetchReturning(json(200, { data: { id: 'a' }, meta: { nextCursor: 'n' } }));
    const result = await api.post('/things', { name: 'x' }, Item, { fetchImpl });
    expect(result).toEqual({ ok: true, status: 200, data: { id: 'a' }, meta: { nextCursor: 'n' } });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('/api/v1/things');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', body: '{"name":"x"}' });
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect((init?.headers as Record<string, string>)['x-csrf-token']).toBe('preset-token-0123456789abcdef');
  });

  it('handles 204 with no body', async () => {
    const result = await api.delete('/things/1', { fetchImpl: fetchReturning(new Response(null, { status: 204 })) });
    expect(result).toEqual({ ok: true, status: 204, data: undefined });
  });

  it('passes the API error envelope through, including field paths and request id', async () => {
    const body = { error: { code: 'VALIDATION_FAILED', message: 'Some fields need attention.', fields: [{ path: 'couple.name', message: 'Required' }], requestId: 'rid-9' } };
    const result = await apiRequest('/things', { method: 'POST', body: {}, fetchImpl: fetchReturning(json(422, body)) });
    expect(result).toEqual({ ok: false, status: 422, error: body.error });
  });

  it('maps a proxy error page (API down) to SERVICE_UNAVAILABLE', async () => {
    const html = new Response('<html>Internal Server Error</html>', { status: 500, headers: { 'content-type': 'text/html' } });
    const result = await api.get('/health/ready', Item, { fetchImpl: fetchReturning(html) });
    expect(result).toMatchObject({ ok: false, status: 500, error: { code: 'SERVICE_UNAVAILABLE' } });
  });

  it('maps network failures and aborts without throwing', async () => {
    expect(await api.get('/x', Item, { fetchImpl: fetchReturning(new TypeError('fetch failed')) })).toMatchObject({
      ok: false,
      status: 0,
      error: { code: 'NETWORK_ERROR' },
    });
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    expect(await api.get('/x', Item, { fetchImpl: fetchReturning(abort) })).toMatchObject({ error: { code: 'ABORTED' } });
  });

  it('rejects a success body that does not match the schema or the envelope', async () => {
    expect(await api.get('/x', Item, { fetchImpl: fetchReturning(json(200, { data: { id: 7 } })) })).toMatchObject({
      ok: false,
      error: { code: 'UNEXPECTED_RESPONSE', requestId: 'rid-1' },
    });
    expect(await api.get('/x', Item, { fetchImpl: fetchReturning(json(200, { id: 'a' })) })).toMatchObject({
      error: { code: 'UNEXPECTED_RESPONSE' },
    });
  });
});

describe('CSRF handling', () => {
  type Call = { url: string; method: string; csrf: string | undefined };

  /** A fake API: /auth/csrf hands out tokens; writes need the current token. */
  function fakeApi(current: { token: string }) {
    const calls: Call[] = [];
    const writes: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const call = { url, method: init?.method ?? 'GET', csrf: headers['x-csrf-token'] };
      calls.push(call);
      if (url === '/api/v1/auth/csrf') return json(200, { data: { csrfToken: current.token } });
      if (call.csrf !== current.token) {
        return json(403, { error: { code: 'CSRF_INVALID', message: 'Reload', requestId: 'r' } });
      }
      writes.push(url);
      return json(200, { data: { id: 'saved' } });
    });
    return { calls, writes, fetchImpl };
  }

  it('fetches a token once, then sends it on unsafe requests only', async () => {
    const { setCsrfToken } = await import('../lib/api-client');
    setCsrfToken(undefined);
    const current = { token: 'token-aaaaaaaaaaaaaaaaaaaaaaaa' };
    const { calls, fetchImpl } = fakeApi(current);
    await api.post('/things', {}, Item, { fetchImpl });
    await api.post('/things', {}, Item, { fetchImpl });
    await api.get('/things/1', Item, { fetchImpl });
    expect(calls.filter((c) => c.url === '/api/v1/auth/csrf')).toHaveLength(1);
    expect(calls.filter((c) => c.method === 'POST').every((c) => c.csrf === current.token)).toBe(true);
    expect(calls.find((c) => c.method === 'GET' && c.url === '/api/v1/things/1')?.csrf).toBeUndefined();
  });

  it('after rotation, a stale token is refreshed and the write happens exactly once', async () => {
    const { setCsrfToken } = await import('../lib/api-client');
    setCsrfToken('token-old-aaaaaaaaaaaaaaaaaaaa');
    const current = { token: 'token-new-bbbbbbbbbbbbbbbbbbbb' };
    const { writes, fetchImpl } = fakeApi(current);
    const result = await api.post('/things', {}, Item, { fetchImpl });
    expect(result.ok).toBe(true);
    expect(writes).toEqual(['/api/v1/things']);
  });

  it('retries at most once', async () => {
    const { setCsrfToken } = await import('../lib/api-client');
    setCsrfToken(undefined);
    let n = 0;
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      if (String(input) === '/api/v1/auth/csrf') return json(200, { data: { csrfToken: `token-${n++}-cccccccccccccccccccc` } });
      return json(403, { error: { code: 'CSRF_INVALID', message: 'Reload', requestId: 'r' } });
    });
    const result = await api.post('/things', {}, Item, { fetchImpl });
    expect(result).toMatchObject({ ok: false, status: 403, error: { code: 'CSRF_INVALID' } });
    expect(fetchImpl.mock.calls.filter(([u]) => String(u) !== '/api/v1/auth/csrf')).toHaveLength(2);
  });
});
