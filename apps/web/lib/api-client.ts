import {
  API_BASE_PATH,
  ApiErrorBodySchema,
  CSRF_HEADER,
  CsrfDataSchema,
  REQUEST_ID_HEADER,
  type ClientErrorCode,
  type FieldIssue,
  type KnownErrorCode,
  type Meta,
} from '@lovaura/contracts';
import type { z } from 'zod';

/**
 * Typed same-origin client for the Lovaura API. It only ever calls relative /api/v1 paths (never another
 * origin), sends cookies same-origin only, and turns every outcome into a value: it never throws for HTTP,
 * network or parsing failures, so screens can branch on `result.ok` and `error.code`.
 */

export type ApiError = {
  code: KnownErrorCode | ClientErrorCode | (string & {});
  message: string;
  fields?: FieldIssue[] | undefined;
  requestId?: string | undefined;
};

export type ApiResult<T> =
  | { ok: true; status: number; data: T; meta?: Meta }
  | { ok: false; status: number; error: ApiError };

export type ApiRequestOptions<T> = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** JSON-serialized. Omit for requests without a body. */
  body?: unknown;
  /** Validates `data` of a success envelope. Omit only for 204 endpoints. */
  schema?: z.ZodType<T>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Injected in tests. */
  fetchImpl?: typeof fetch;
};

const FALLBACK_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: 'We could not reach Lovaura. Check your connection and try again.',
  UNEXPECTED_RESPONSE: 'Something went wrong. Please try again.',
  ABORTED: 'The request was cancelled.',
  SERVICE_UNAVAILABLE: 'Lovaura is temporarily unavailable. Please try again shortly.',
};

function clientError(status: number, code: string, requestId?: string | null): ApiResult<never> {
  return {
    ok: false,
    status,
    error: { code, message: FALLBACK_MESSAGES[code] ?? FALLBACK_MESSAGES.UNEXPECTED_RESPONSE!, ...(requestId ? { requestId } : {}) },
  };
}

// ---- CSRF (P08) -------------------------------------------------------------------------------------------
// Unsafe requests carry the session's CSRF token. It lives only in memory (never localStorage) and is fetched
// from GET /auth/csrf on first need. Sign-in rotates the session, so callers store the token it returns.
let csrfToken: string | undefined;
let csrfPending: Promise<string | undefined> | undefined;

export function setCsrfToken(token: string | undefined): void {
  csrfToken = token;
}

async function ensureCsrfToken(doFetch: typeof fetch, refresh = false): Promise<string | undefined> {
  if (csrfToken && !refresh) return csrfToken;
  csrfPending ??= (async () => {
    try {
      const res = await doFetch(apiUrl('/auth/csrf'), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const parsed = CsrfDataSchema.safeParse(((await res.json()) as { data?: unknown })?.data);
      csrfToken = parsed.success ? parsed.data.csrfToken : undefined;
    } catch {
      csrfToken = undefined;
    }
    return csrfToken;
  })().finally(() => {
    csrfPending = undefined;
  });
  return csrfPending;
}

const UNSAFE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/** Builds the same-origin URL. Rejects absolute URLs and protocol-relative paths. */
export function apiUrl(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('://') || path.includes('\\')) {
    throw new Error('apiUrl expects a relative API path such as "/health/ready"');
  }
  return `${API_BASE_PATH}${path}`;
}

/**
 * Sends a request. Unsafe methods get the CSRF token; if the API answers 403 CSRF_INVALID (stale token after a
 * sign-in elsewhere, expired session), the client fetches a fresh token and retries exactly once. That retry
 * is safe: the API rejects a bad token before any handler runs, so the first attempt wrote nothing.
 */
export async function apiRequest<T = void>(path: string, options: ApiRequestOptions<T> = {}): Promise<ApiResult<T>> {
  const doFetch = options.fetchImpl ?? fetch;
  const method = options.method ?? 'GET';
  if (!UNSAFE_METHODS.has(method)) return send(path, options, undefined);
  const first = await send(path, options, await ensureCsrfToken(doFetch));
  if (first.ok || first.error.code !== 'CSRF_INVALID') return first;
  return send(path, options, await ensureCsrfToken(doFetch, true));
}

async function send<T>(path: string, options: ApiRequestOptions<T>, csrf: string | undefined): Promise<ApiResult<T>> {
  const doFetch = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  if (csrf) headers[CSRF_HEADER] = csrf;
  const init: RequestInit = { method: options.method ?? 'GET', headers, credentials: 'same-origin', cache: 'no-store' };
  if (options.signal) init.signal = options.signal;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let res: Response;
  try {
    res = await doFetch(apiUrl(path), init);
  } catch (err) {
    return clientError(0, (err as { name?: string })?.name === 'AbortError' ? 'ABORTED' : 'NETWORK_ERROR');
  }
  const requestId = res.headers.get(REQUEST_ID_HEADER);

  if (res.status === 204) {
    return res.ok ? { ok: true, status: 204, data: undefined as T } : clientError(res.status, 'UNEXPECTED_RESPONSE', requestId);
  }

  let json: unknown;
  try {
    json = (res.headers.get('content-type') ?? '').includes('application/json') ? await res.json() : undefined;
  } catch {
    json = undefined;
  }

  if (!res.ok) {
    const parsed = ApiErrorBodySchema.safeParse(json);
    if (parsed.success) return { ok: false, status: res.status, error: parsed.data.error };
    // No API envelope: the proxy answered (API down, gateway error) or something unexpected happened.
    return clientError(res.status, res.status >= 500 ? 'SERVICE_UNAVAILABLE' : 'UNEXPECTED_RESPONSE', requestId);
  }

  if (typeof json !== 'object' || json === null || !('data' in json)) {
    return clientError(res.status, 'UNEXPECTED_RESPONSE', requestId);
  }
  const envelope = json as { data: unknown; meta?: Meta };
  let data = envelope.data as T;
  if (options.schema) {
    const parsed = options.schema.safeParse(envelope.data);
    if (!parsed.success) return clientError(res.status, 'UNEXPECTED_RESPONSE', requestId);
    data = parsed.data;
  }
  return envelope.meta === undefined
    ? { ok: true, status: res.status, data }
    : { ok: true, status: res.status, data, meta: envelope.meta };
}

export const api = {
  get: <T>(path: string, schema: z.ZodType<T>, options: Omit<ApiRequestOptions<T>, 'method' | 'schema' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'GET', schema }),
  post: <T>(path: string, body: unknown, schema?: z.ZodType<T>, options: Omit<ApiRequestOptions<T>, 'method' | 'schema' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'POST', body, ...(schema ? { schema } : {}) }),
  patch: <T>(path: string, body: unknown, schema?: z.ZodType<T>, options: Omit<ApiRequestOptions<T>, 'method' | 'schema' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body, ...(schema ? { schema } : {}) }),
  delete: (path: string, options: Omit<ApiRequestOptions<void>, 'method' | 'schema' | 'body'> = {}) =>
    apiRequest<void>(path, { ...options, method: 'DELETE' }),
};
