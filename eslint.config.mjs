import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/.next-*/**', '**/playwright-report/**', '**/test-results/**', '**/next-env.d.ts', '**/coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      // Express identifies error handlers by arity, so unused leading-underscore parameters are intentional.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
    },
    plugins: {
      '@next/next': nextPlugin,
      'react-hooks': reactHooks,
    },
    settings: {
      next: { rootDir: 'apps/web' },
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      ...reactHooks.configs.recommended.rules,
      // Server secrets must never reach the web bundle: only NEXT_PUBLIC_* and NODE_ENV may be read here.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.object.name='process'][object.property.name='env'][property.name!=/^(NEXT_PUBLIC_\\w+|NODE_ENV)$/]",
          message: 'apps/web may only read NEXT_PUBLIC_* or NODE_ENV environment variables.',
        },
      ],
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@lovaura/api', '@lovaura/api/*'], message: 'The web app must not import API (server) code.' }] },
      ],
    },
  },
  {
    // Build-time configuration runs only on the server, so it may read server-side variables.
    files: ['apps/web/next.config.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
