# BUILD_STATE

**Last passed phase:** P02 Local data services (2026-12-14). P01 also passed in the same session.
**Next phase:** P03 Database migration runner. **Branch:** none yet (git initialized, no commits).

## Key paths
- Root: `package.json` (npm workspaces), `tsconfig.base.json`, `eslint.config.mjs`, `vitest.config.mts`, `compose.yaml`, `.env.example`
- `apps/web` Next 16.5 App Router + Tailwind 4 (:3000). `apps/api` Express 5 (:3900); `src/app.ts`, `src/server.ts`, `src/config/index.ts`
- `packages/contracts` Zod (built to `dist`, root pre-scripts build it first)
- `scripts/vitest.mjs` (Windows drive-casing launcher), `scripts/infra-init.mjs`, `scripts/infra-check.mjs`, `scripts/lib/local-infra.mjs`

## Contract
- `GET /api/v1/health/live` → `{ data: { status: "ok", service: "api" } }` (`HealthLiveSchema`)

## Decisions
- TypeScript pinned ~6.0 (typescript-eslint does not support TS 7 yet). Node 24 / npm 11, engine-strict.
- Object store: SeaweedFS 4.57 (MinIO no longer ships community images). Postgres 17.12 on 127.0.0.1:**55432** (5432 is taken by a local Postgres).
- API config validated by Zod at startup; requires DATABASE_URL and S3_BUCKET; reads root `.env` outside production.

## Commands run (exit codes)
- `npm ci` 0 · `npm run lint` 0 · `npm run typecheck` 0 · `npm test` 0 (3 files, 15 tests) · `npm run build` 0
- `npm run dev`: landing 200, health/live 200; second `npm run dev` → clear EADDRINUSE on 3000 and 3900, exit 1
- `npm run infra:up` twice: 0 and 0 (idempotent) · `npm run infra:check` 0: SDK put/get ok, anon GET 403, anon LIST 403
- `infra:down` → `infra:up` → `infra:check`: object and DB markers kept from the first run · unreachable store → exit 1
- API without DATABASE_URL → exit 1 with a named-variable message · web bundle scanned: no secrets

## Unresolved / unverified
- Remote CI not set up (P05). No commits yet. Docker containers left running (`npm run infra:down` stops them).
