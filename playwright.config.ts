import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against real development servers on their own ports (web 3100, API 3910), so they can
 * run while a developer's `npm run dev` (3000/3900) is up. The API uses the isolated test database.
 * Run with `npm run test:e2e` (after `npm run infra:up`).
 */
const WEB_PORT = 3100;
const API_PORT = 3910;

if (existsSync('.env')) process.loadEnvFile('.env'); // real environment variables (CI) win
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? '';
const db = URL.canParse(testDatabaseUrl) ? new URL(testDatabaseUrl) : undefined;
if (!db || !['127.0.0.1', 'localhost', '::1', '[::1]'].includes(db.hostname) || !db.pathname.endsWith('_test')) {
  throw new Error('E2E tests need TEST_DATABASE_URL pointing at a local *_test database (see .env.example).');
}

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    // Mobile smoke: Android-sized viewport, touch and mobile user agent.
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      name: 'api',
      command: 'npx tsx src/index.ts',
      cwd: 'apps/api',
      url: `http://127.0.0.1:${API_PORT}/api/v1/health/live`,
      env: {
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        HOST: '127.0.0.1',
        APP_ORIGIN: `http://127.0.0.1:${WEB_PORT}`, // the only origin allowed to send unsafe requests
        DATABASE_URL: testDatabaseUrl, // dedicated test data only
        TEST_DATABASE_URL: '',
        LOG_LEVEL: 'warn',
      },
      reuseExistingServer: !isCI,
      timeout: 60_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      name: 'web',
      command: `npx next dev --port ${WEB_PORT} --hostname 127.0.0.1`,
      cwd: 'apps/web',
      url: `http://127.0.0.1:${WEB_PORT}/`,
      env: {
        INTERNAL_API_URL: `http://127.0.0.1:${API_PORT}`,
        NEXT_DIST_DIR: '.next-e2e',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
