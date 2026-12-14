# BUILD_STATE

**Last passed phase:** P08 Session protection (2026-12-14). P06 and P07 passed in the same session.
**Next phase:** P09 Sign-in UI. **Branch:** `main` (P01–P02 pushed; P03–P08 not committed yet). Previous note: `docs/history/2026-12-14-P03-P05.md`.

## Key paths
- Auth: `apps/api/src/auth/` — `challenges.ts` (issue/consume, HMAC, FOR UPDATE), `users.ts`, `session-store.ts` (PG store, revokeUser, prune), `session.ts` (cookie, lifetime, CSRF, requireOwner), `rate-limit.ts`, `mail.ts` (SMTP + fake), `routes.ts`, `index.ts` (createAuth, WEBHOOK_PATHS)
- Migrations: `0002-owner-identity` (users, sessions, login_challenges), `0003-rate-limits`
- Contracts: `packages/contracts/src/auth.ts`; new error codes CSRF_INVALID, CODE_INVALID, CODE_EXPIRED
- Web: `apps/web/lib/api-client.ts` (CSRF token in memory, one retry on CSRF_INVALID)
- Infra: Mailpit in `compose.yaml` (SMTP 1025, inbox 8025); `infra:check` covers it
- Tests: `apps/api/test/integration/identity.int.test.ts`, `auth-http.int.test.ts`; `tests/e2e/auth.spec.ts`

## Contract
- `/auth/csrf`, `/auth/request-code` (202), `/auth/verify-code`, `/auth/me`, `/auth/logout` (204); unsafe requests need `X-CSRF-Token` + allowed Origin

## Decisions (D-016..D-021)
- Email code is the baseline pending Q2. Own PG session store. PG rate limits (HMAC subjects). Mailpit locally. Code in email subject (proposed).

## Commands run (exit codes)
- From clean `npm ci` 0: lint 0 · typecheck 0 · `npm test` 0 (58) · infra:up 0 · infra:check 0 (incl. Mailpit) · db:migrate:test ×2 0 · test:integration 0 (41 + 1 Linux-only skipped) · build 0 · test:e2e 0 (8: desktop + mobile)
- `npm run db:migrate` (dev) applied 0002 and 0003
- Live via :3000 proxy + real Mailpit: csrf → request-code 202 → mail arrived → resend 429 → verify 200, token rotated → me 200 → logout with old token 403, new token 204 → me 401 → replayed signed-in cookie 401 → wrong origin 403; code in dev log: 0
- Secret scans: web bundle 0, repo files 0

## Unresolved / unverified
- Remote CI not run yet (needs a push). Real SMTP provider not activated (out of scope). Q1 and Q2 open. SIGTERM test Linux-only.
