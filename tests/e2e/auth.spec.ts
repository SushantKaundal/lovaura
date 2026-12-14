import { expect, test, type APIRequestContext } from '@playwright/test';

// Email sign-in through the real stack: web proxy → API → test database → Mailpit (local mail catcher).
// API-level for now; the sign-in screens arrive in P09.

const MAILPIT = 'http://127.0.0.1:8025/api/v1';

async function latestCode(request: APIRequestContext, to: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const search = await request.get(`${MAILPIT}/search`, { params: { query: `to:"${to}"` } });
    const id = ((await search.json()) as { messages: { ID: string }[] }).messages[0]?.ID;
    if (id) {
      const message = (await (await request.get(`${MAILPIT}/message/${id}`)).json()) as { Text: string };
      const code = message.Text.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('no sign-in email arrived');
}

test('sign in with an emailed code, reload, sign out', async ({ request, baseURL }, testInfo) => {
  const email = `e2e-${testInfo.project.name}-${Date.now()}@example.com`;
  const origin = { Origin: baseURL as string };

  const csrf = ((await (await request.get('/api/v1/auth/csrf')).json()) as { data: { csrfToken: string } }).data.csrfToken;
  const requested = await request.post('/api/v1/auth/request-code', {
    headers: { ...origin, 'X-CSRF-Token': csrf },
    data: { email },
  });
  expect(requested.status()).toBe(202);
  const { challengeId } = ((await requested.json()) as { data: { challengeId: string } }).data;

  const code = await latestCode(request, email);
  const verified = await request.post('/api/v1/auth/verify-code', {
    headers: { ...origin, 'X-CSRF-Token': csrf },
    data: { challengeId, code },
  });
  expect(verified.status()).toBe(200);
  const body = (await verified.json()) as { data: { user: { email: string }; csrfToken: string } };
  expect(body.data.user.email).toBe(email);
  expect(body.data.csrfToken).not.toBe(csrf);

  expect((await request.get('/api/v1/auth/me')).status()).toBe(200);

  // The pre-sign-in token no longer works; the rotated one does.
  expect((await request.post('/api/v1/auth/logout', { headers: { ...origin, 'X-CSRF-Token': csrf } })).status()).toBe(403);
  expect((await request.post('/api/v1/auth/logout', { headers: { ...origin, 'X-CSRF-Token': body.data.csrfToken } })).status()).toBe(204);
  expect((await request.get('/api/v1/auth/me')).status()).toBe(401);
});
