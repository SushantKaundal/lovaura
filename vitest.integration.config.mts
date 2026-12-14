import { defineConfig } from 'vitest/config';

// Integration tests use the real local test database (TEST_DATABASE_URL, guarded to *_test on loopback).
// Run through `npm run test:integration`, after `npm run infra:up`.
export default defineConfig({
  test: {
    include: ['apps/*/test/integration/**/*.int.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
