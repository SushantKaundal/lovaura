# All 65 Phases (condensed)

Tick `[x]` when a phase passes its acceptance checks and is committed. Add the date. Full original wording is in the PDF (phase N is on page N+13).
Each phase: **implement only this phase → run its checks → update `docs/BUILD_STATE.md` and this file → stop.**

## Foundation
- [x] *(2026-12-14)* **P01 Repository baseline**: npm workspaces, Node 24 pinned, Next (TS + Tailwind) :3000, Express 5 :3900, Zod contracts lib; dev, build, lint, typecheck, test scripts; smoke test; `.env.example`; PowerShell start notes. *Check:* clean `npm ci` plus 4 scripts, `GET /api/v1/health/live`, a clear port-conflict error.
- [x] *(2026-12-14)* **P02 Local data services**: Compose with Postgres 17 plus local S3 (health checks, named volumes, loopback), private bucket init, test DB, Zod config validation, `infra:up/down`. *Check:* object round-trip, anonymous GET fails, data survives restart, missing `DATABASE_URL` fails clearly.
- [x] *(2026-12-14)* **P03 Migration runner**: Sequelize 6 + Umzug, `db:migrate/status/rollback:test` (test-DB guard), `/health/ready` with a DB probe, graceful shutdown. *Check:* ready 503 while live stays 200 when the DB is down.
- [x] *(2026-12-14)* **P04 HTTP conventions**: dev rewrite `/api/v1`, request IDs, safe logging, 256 KiB limit, envelope, typed web client. *Check:* unknown route, bad JSON, oversize, exception: no leaks.
- [x] *(2026-12-14)* **P05 Automated checks**: Vitest, Supertest, Playwright wired; CI: install, static, migrate, tests, build, mobile smoke. *Check:* a failing assertion fails the process. **Reforecast the timeline.**

## Owner accounts
- [x] *(2026-12-14)* **P06 Identity store**: users, session store, login_challenges (HMAC, 10 min, 5 attempts, lock). *Check:* fake clock, replay, mixed-case email, race: one winner.
- [x] *(2026-12-14)* **P07 Email login endpoints**: request-code (202), verify-code, me, logout, rate limits, mail adapter. *Check:* full sign-in with fake mail; no code logged.
- [x] *(2026-12-14)* **P08 Session protection**: cookie flags, `requireOwner`, `/auth/csrf`, CSRF plus Origin, reserved webhook path. *Check:* missing token or wrong origin fails; works after rotation.
- [ ] **P09 Sign-in UI**: email plus code screens, paste, cooldown, a11y, safe return paths, guarded /dashboard and /editor. *Check:* 360 px with keyboard open; external redirect blocked.

## Invitation data
- [ ] **P10 Content contract**: WeddingContentV1 draft and strict schemas, issue paths, 3 fixtures (full, names-only, minimal). See [WEDDING-FORM-SPEC](../01-requirements/WEDDING-FORM-SPEC.md).
- [ ] **P11 Invitation storage**: invitations plus invitation_versions tables, owner-scoped CRUD, CAS revision. *Check:* cross-owner fails; same-revision race has one winner.
- [ ] **P12 Draft API**: POST/GET list, GET/PATCH, validate; idempotent create; 409/422/404; cursor pagination.
- [ ] **P13 Owner dashboard**: empty, loading, error, populated cards; New and Resume; persisted create key; default template.

## Wedding editor
- [ ] **P14 Editor shell and autosave**: steps, progress, sticky mobile actions, 800 ms debounce, serialized saves, 409 handling.
- [ ] **P15 Couple and family**: names, order, family lines, host, blessing, message, hashtag, counters, contact visibility.
- [ ] **P16 Ceremony schedule**: presets, local to UTC, zone confirm, DST handling, primary, reorder. *Check:* 18:30 IST stored as 13:00Z.
- [ ] **P17 Venues and travel**: venue, address, Maps link (auto-built), copy venue, hotel, transport, contacts.
- [ ] **P18 Story and options**: 8 milestones, album URL, closing note, RSVP settings, wishes toggle.

## Photos and music
- [ ] **P19 Upload tickets**: media_assets, presigned POST (5 min, type and size), quota reservation, CORS.
- [ ] **P20 Photo normalization**: complete endpoint, job queue, Sharp: orient, strip EXIF and GPS, 480/960/1600 WebP.
- [ ] **P21 Photo controls**: upload UI (2 parallel, retry, cancel), slots, focal point, alt text, ownership checks.
- [ ] **P22 Music selection**: catalog with rights records, test tone locally, opt-in player, no autoplay.

## Guest experience
- [ ] **P23 Public display model**: DisplayWedding allowlist projection, section components, template registry, canary tests.
- [ ] **P24 Opening and countdown**: open or open silently, cover, countdown, celebration at zero, reduced motion.
- [ ] **P25 Events and calendar**: event cards, copy address, directions, RFC 5545 `.ics` per event.
- [ ] **P26 Story and gallery**: family welcome, story, gallery, accessible lightbox, farewell, 320 px no overflow.
- [ ] **P27 Royal Rajasthan and live preview**: first full theme; owner-only noindex preview, phone and wide views.
- [ ] **P28 Template catalog**: /templates, demos, selection survives sign-in, switch theme with revision check.

## Publishing and sharing
- [ ] **P29 Publication transaction**: slugs, entitlements (test fixture only), locked publish transaction, idempotent.
- [ ] **P30 Public route `/i/[slug]`**: unlisted only, signed media URLs, no-store, noindex, neutral unavailable page.
- [ ] **P31 Publish/unpublish UI**: review checklist, payment-required state, Publish, Update live, Unpublish.
- [ ] **P32 PIN access**: Argon2id PIN, unlock (throttled), 2 h scoped grant, revoke on rotate or unpublish.
- [ ] **P33 WhatsApp and QR**: copy link, native share, wa.me fallback, QR PNG with quiet zone, editable share text.

## Guest responses
- [ ] **P34 RSVP persistence**: rsvps table, guarded POST, edit capability cookie, PATCH by receipt.
- [ ] **P35 RSVP form**: deadline in the wedding zone, attend or decline, party size, events, pending, retry, edit.
- [ ] **P36 Attendance dashboard**: list, search, filters, per-event totals, safe CSV export, delete. *Check:* 2+4+decline = 6 people.
- [ ] **P37 Moderated wishes**: wishes table, pending by default, owner approve, hide, reject, delete.
- [ ] **P38 Wishes UI**: guest form plus consent, approved batches, moderation tabs.

## Payment and access
- [ ] **P39 Server-owned offer**: orders, payments, provider_events; 69900 paise / 180 days; idempotent grant.
- [ ] **P40 Gateway order creation**: reserve locally, then Razorpay order; timeout marked unknown.
- [ ] **P41 Checkout verification**: signature plus fetch status, shared settlement, grant only on capture.
- [ ] **P42 Webhook intake**: raw-body HMAC, unique inbox, ack duplicates.
- [ ] **P43 Settlement and reconciliation**: worker, leases, stale-order reconcile, refunds revoke, review queue.
- [ ] **P44 Payment UI**: price and terms, Checkout on click, states, Check status, back to Publish (never auto-publish).

## Template collection (one theme per session, see [THEMES](../03-templates/THEMES.md))
- [ ] **P45 Ivory Minimal** · [ ] **P46 Rose Garden** · [ ] **P47 Punjabi Celebration** · [ ] **P48 Midnight Cinema** · [ ] **P49 Nikah Elegance** · [ ] **P50 Anand Karaj** · [ ] **P51 Chapel Linen** · [ ] **P52 Modern Noir** · [ ] **P53 Marigold Courtyard**

## Finishing the product
- [ ] **P54 Per-household greetings**: token links (fragment then POST exchange), revoke, never bypass the PIN.
- [ ] **P55 Card export**: 1080×1350 PNG plus print PDF, local renderer, QR decodes, neutral PIN card.
- [ ] **P56 Owner insights**: approximate opens (dedupe, no tracking), RSVP and wish counts, can disable.
- [ ] **P57 Expiry and deletion**: read-time expiry, delete with 30-day recovery, dry-run-first cleanup.
- [ ] **P58 Storefront and support**: landing, pricing, FAQ, help, privacy, terms, refunds (flag unapproved text).

## Release engineering
- [ ] **P59 Journey regression suite**: full owner-to-guest E2E with fake mail and payments, twice from an empty DB.
- [ ] **P60 Accessibility and speed**: axe plus manual, all 10 at 320/390 px; <1.5 MiB, LCP <2.5 s, CLS <0.1.
- [ ] **P61 Access and privacy review**: access matrix (anon, guest, owner A, owner B × all operations), redaction, CSP, deps.
- [ ] **P62 Production containers**: multi-stage non-root images, one-shot migrate, release compose.
- [ ] **P63 Staging deployment**: NGINX, TLS, authorized staging only, sandbox keys.
- [ ] **P64 Backups and observability**: alerts with owners, encrypted backups, timed restore drill, rollback drill.
- [ ] **P65 Launch decision**: dated PASS/FAIL/UNVERIFIED checklist, pilot rollout plan, explicit go authorization.
