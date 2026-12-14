# Stack and Repository Structure

Suggested compatibility targets from the blueprint. Verify current supported versions at P01, lock exact versions, commit `package-lock.json`.

## Web (`apps/web`)
- Node.js 24, npm workspaces, TypeScript strict.
- Next.js App Router plus its matching React version.
- Tailwind for layout and spacing; **CSS custom properties per theme**; Motion for optional transitions; semantic HTML.
- React Hook Form plus Zod (shared contracts). Luxon for dates and IANA zones.
- Browser `fetch` to the same-origin `/api/v1`. Add TanStack Query only if needed.
- Load **only the selected theme's** bundle, never all 10.
- Port **3000**.

## API (`apps/api`)
- Express 5 (TypeScript), port **3900**, routes under `/api/v1`.
- Sequelize 6 + `pg` + Umzug migrations on **PostgreSQL 17**. Runtime schema sync disabled.
- `express-session` 1.19 with our own PostgreSQL store (D-017). Nodemailer 10 (SMTP; Mailpit locally, D-019).
- Argon2id for PINs; Node `crypto` for opaque tokens and HMACs.
- AWS SDK v3 for S3 (presigned POST uploads, signed GETs). Local S3-compatible service in dev: **SeaweedFS** (D-007).
- Sharp for image normalization. `qrcode` for PNGs (an independent decoder in tests).
- Razorpay server SDK plus Standard Checkout.

## Worker (`apps/api/src/worker`)
- A separate process reusing the API domain services.
- PostgreSQL-backed jobs (`state`, `next_attempt_at`, `attempts`, `lease_until`), lease plus heartbeat, 5 attempts, exponential backoff.
- Jobs: image processing, payment inbox and reconciliation, cleanup and retention.
- `IMAGE_CONCURRENCY=1` to start. Measure before raising it.

## Shared (`packages/contracts`)
- Zod schemas and inferred types: wedding content (draft and publish), display model, HTTP envelopes, billing, music catalog, calendar helpers, time helpers.

## Testing
- Vitest (unit), Supertest (API integration), Playwright (e2e, including a mobile profile).
- `npm run test:integration`, `npm run test:e2e` against isolated test DB and services.
- Implemented in P05: Vitest 5 (unit, `vitest.config.mts`), Supertest + test DB (`vitest.integration.config.mts`, `*.int.test.ts`), Playwright 1.66 (`playwright.config.ts`, `tests/e2e`, desktop + Pixel 7 projects). `npm run check` runs lint, typecheck, unit, integration and build. CI: `.github/workflows/ci.yml`.
- Migrations (P03): `apps/api/src/db/` (sequelize factory, migrator, guard, CLI, `migrations/index.ts` explicit list).

## Operations
- 3 processes, 1 repo: web, api, worker.
- Docker Compose (local infra; release compose later) plus NGINX (`/api/v1/` to the API, everything else to web).
- No second process supervisor inside containers. The API binds to a private interface in production.

## Planned repo layout
```
/
├─ apps/
│  ├─ web/            # Next.js: landing, templates, sign-in, dashboard, editor, /i/[slug]
│  │  └─ templates/   # royal-v1, ivory-v1, rose-v1, ... (10 themes)
│  └─ api/
│     ├─ src/http, auth, invitations, media, publication, public, rsvp, wishes,
│     │      billing, webhooks, guest-links, metrics, lifecycle, config
│     ├─ src/worker/  # image, billing, retention jobs
│     └─ db/migrations
├─ packages/contracts/ # wedding, display, http, billing, music, calendar, time
├─ tests/              # e2e, fixtures, integration/access
├─ ops/                # staging, nginx, runbooks, restore scripts
├─ docs/BUILD_STATE.md # short session handoff (<40 lines), docs/history/
├─ business/           # this knowledge base
├─ compose.yaml, compose.release.yaml, Dockerfiles
└─ .env.example
```
