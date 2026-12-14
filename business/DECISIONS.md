# Decision Log

Format: ID · date · decision · reason · status. Add new entries at the bottom.

| ID | Date | Decision | Reason | Status |
|---|---|---|---|---|
| D-001 | 2026-12-14 | Adopt the Lovaura Wedding Blueprint (65 phases, stack, data model, API) as the baseline plan. | Detailed, security-conscious, phase-by-phase plan suited to Claude Code sessions. | Accepted |
| D-002 | 2026-12-14 | `business/` folder is the long-lived product knowledge base and replaces the missing `lovaura-plan/BRIEF.md`, `phases/*.md` and `REFERENCE.md`. | Those files were referenced by the PDF but never supplied. | Accepted |
| D-003 | 2026-12-14 | Current scope: **wedding invitations only**. Love Games recorded as the next product, not built in P01–P65. | Founder direction; PDF scope. | Accepted |
| D-004 | 2026-12-14 | Keep shared foundations (auth, billing, media, sharing, templates) product-neutral where it costs nothing, so later products can reuse them. | Lovaura is planned as a family of products. | Proposed |
| D-006 | 2026-12-14 | TypeScript pinned to ~6.0 rather than 7.0. | typescript-eslint supports TS < 6.1 only. Revisit when it supports 7. | Accepted |
| D-007 | 2026-12-14 | Local S3-compatible store is **SeaweedFS** (pinned 4.57), not MinIO. | MinIO stopped publishing community Docker images in 2025. SeaweedFS is Apache-2.0 and supports presigned POST, which P19 needs. Production uses real S3 (or equivalent). | Accepted |
| D-008 | 2026-12-14 | Docker Postgres is published on 127.0.0.1:55432 (overridable with POSTGRES_PORT). | Port 5432 is already used by a Postgres installed on the dev machine. | Accepted |
| D-009 | 2026-12-14 | `npm test` runs Vitest through `scripts/vitest.mjs`. | On Windows, a lowercase `c:\` path (VS Code, Git Bash) makes Vitest load twice and fail. | Accepted |
| D-010 | 2026-12-14 | Package scope `@lovaura/*`, using the PDF spelling. | Q1 (Lovaura vs Lovora) is still open; renaming the scope later is cheap. | Proposed |
| D-011 | 2026-12-14 | Migrations are an explicit, ordered TypeScript list (`apps/api/src/db/migrations/index.ts`) run by Umzug; metadata in `schema_migrations`; each migration and its row commit in one transaction under an advisory lock. | Same behavior under tsx and compiled dist, no half-applied migrations, safe concurrent deploys. | Accepted |
| D-012 | 2026-12-14 | Destructive DB commands only run on TEST_DATABASE_URL when it is on loopback, named `*_test`, differs from DATABASE_URL and NODE_ENV is not production. | Makes it impossible to roll back or reset the dev or production database by mistake. | Accepted |
| D-013 | 2026-12-14 | Request IDs are always server-generated (client `X-Request-Id` ignored). Logs hold only safe scalars; error messages and stacks are logged only with development + `LOG_LEVEL=debug`, redacted. | Prevents log injection and leaking submitted content or connection strings. | Accepted |
| D-014 | 2026-12-14 | E2E runs its own dev servers on ports 3100 (web, `NEXT_DIST_DIR=.next-e2e`) and 3910 (API) against the test DB. | Tests can run while `npm run dev` is up, and never touch dev data. | Accepted |
| D-015 | 2026-12-14 | `uuid` is overridden to ^11.1.1 (root `overrides`) for Sequelize 6. | Clears the moderate uuid advisory; Sequelize only uses v1/v4, verified working. Remove when Sequelize updates. | Accepted |
| D-016 | 2026-12-14 | Owner sign-in built as **email one-time code** (blueprint baseline) while Q2 is open. Challenge, session and `requireOwner` layers are method-neutral, so phone OTP or Google can be added beside it. | Unblocks P06–P09; avoids SMS/DLT cost until decided. | Proposed |
| D-017 | 2026-12-14 | Own PostgreSQL session store (`sessions` table with `user_id`) instead of connect-pg-simple. | Uses the existing Sequelize pool, enables "sign out everywhere", fake-clock testable. | Accepted |
| D-018 | 2026-12-14 | Rate limits are fixed-window counters in PostgreSQL (`rate_limit_counters`), subjects stored as HMAC. | Shared across API processes without adding Redis; no raw emails or IPs at rest. | Accepted |
| D-019 | 2026-12-14 | Local mail catcher: **Mailpit** (pinned v1.35.1) in compose, inbox at http://127.0.0.1:8025. Production refuses unauthenticated or local SMTP. | Real SMTP path in dev and CI with nothing leaving the machine. | Accepted |
| D-020 | 2026-12-14 | CSRF: session-bound token in `X-CSRF-Token` + allowed Origin (Referer fallback) on all unsafe requests, including sign-in. Dev allows APP_ORIGIN plus its localhost/127.0.0.1 twin. Signed-in sessions end 7 days after sign-in regardless of activity. | Blueprint P08 rules; the twin avoids a confusing dev failure. | Accepted |
| D-021 | 2026-12-14 | The sign-in email subject includes the code ("123456 is your Lovaura sign-in code"). | Faster sign-in on phones (visible in notifications). Revisit if the email provider or security review objects. | Proposed |
| D-005 | 2026-12-14 | Proposed offer INR 699 / 180 days / 1 invitation stays a configurable server setting, not hard-coded. | The PDF marks it illustrative; the price needs pilot testing. | Proposed |
