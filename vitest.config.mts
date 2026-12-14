import { defineConfig } from 'vitest/config';

// Run through `npm test` (scripts/vitest.mjs), which fixes Windows drive-letter casing first.
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/*.int.test.ts'],
    environment: 'node',
  },
});
