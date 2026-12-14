import { expect, test } from '@playwright/test';

// Runs in both projects: desktop-chromium and mobile-chromium (the mobile smoke check).

test('landing page renders and reaches the API through same-origin /api/v1', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Digital wedding invitations' })).toBeVisible();
  // browser → Next rewrite → API → test database
  await expect(page.getByTestId('api-status')).toHaveAttribute('data-status', 'ready');
  await expect(page.getByTestId('api-status')).toHaveText('Service ready');
});

test('no horizontal overflow at this viewport', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('API errors arrive as the shared envelope with a request id', async ({ request }) => {
  const res = await request.get('/api/v1/does-not-exist');
  expect(res.status()).toBe(404);
  const body = (await res.json()) as { error: { code: string; requestId: string } };
  expect(body.error.code).toBe('NOT_FOUND');
  expect(body.error.requestId).toBe(res.headers()['x-request-id']);
});
