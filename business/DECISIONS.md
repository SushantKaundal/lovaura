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
| D-005 | 2026-12-14 | Proposed offer INR 699 / 180 days / 1 invitation stays a configurable server setting, not hard-coded. | The PDF marks it illustrative; the price needs pilot testing. | Proposed |
