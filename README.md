# Lovaura

Digital wedding invitations: a mobile wedding website, a QR code and an owner dashboard.
Product context, plan and decisions live in [business/](business/README.md).

## Workspace

| Path | What | Port |
|---|---|---|
| `apps/web` | Next.js App Router website (TypeScript, Tailwind). Proxies `/api/v1` to the API in development. | 3000 |
| `apps/api` | Express 5 API, routes under `/api/v1`; migrations in `src/db` | 3900 |
| `packages/contracts` | Shared Zod schemas and types (health, HTTP envelopes) | – |
| `tests/e2e` | Playwright end-to-end tests | 3100 / 3910 |

## Requirements

- Node.js 24 (see `.nvmrc`) and npm 11. `engine-strict` blocks other Node versions.
- Docker Desktop (local Postgres and object storage).

## Start on Windows (PowerShell)

```powershell
cd C:\Users\<you>\Desktop\lovora
npm ci                        # install exactly what package-lock.json says
Copy-Item .env.example .env   # first time only; fill DATABASE_URL and S3_* using the comments inside
npm run infra:up              # start Postgres 17, local S3 and Mailpit in Docker (needs Docker Desktop running)
npm run db:migrate            # apply database migrations (safe to repeat)
npm run dev                   # web on http://localhost:3000, API on http://localhost:3900
```

Check it works:

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/v1/health/ready   # via the web proxy: data.status = ready
Start-Process http://127.0.0.1:3000                           # landing page shows "Service ready"
```

Sign-in emails never leave your machine in development: open the Mailpit inbox at http://127.0.0.1:8025
to read the 6-digit code. Your `.env` needs `SESSION_SECRET` and `OTP_HMAC_SECRET` (see `.env.example`).

Stop with `Ctrl+C`. If you see `Port 3000/3900 ... already in use`, another copy is already running: close it first.
`npm run infra:down` stops the containers and keeps their data.

## Database

```powershell
npm run db:migrate          # dev database (DATABASE_URL)
npm run db:status           # applied and pending migrations
npm run db:migrate:test     # test database (TEST_DATABASE_URL)
npm run db:rollback:test    # revert the newest migration, test database only (refuses anything else)
```

New migrations go in `apps/api/src/db/migrations/` and must be added to the list in `index.ts`.

## Quality scripts

```powershell
npm run lint              # ESLint
npm run typecheck         # TypeScript, every workspace
npm test                  # unit tests (no Docker needed)
npm run test:integration  # API + real test database (needs infra:up)
npm run test:e2e          # Playwright, desktop + mobile, own servers on 3100/3910 (needs infra:up)
npm run build             # production build of contracts, API and web
npm run check             # lint + typecheck + unit + integration + build
```

First e2e run on a new machine: `npx playwright install chromium`. Failure reports land in `playwright-report/`
(open with `npx playwright show-report`). CI runs all of this on every push to `main` and every pull request.

`npm test` runs through `scripts/vitest.mjs`, which fixes a Windows issue where a terminal path starting
with lowercase `c:\` makes Vitest load twice. Use the npm scripts rather than calling `npx vitest` directly.
