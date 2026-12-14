# API Contract (base `/api/v1`)

## Envelope (P04)
- Success: `{ data, meta? }`. `204` has an empty body.
- Failure: `{ error: { code, message, fields?, requestId } }`. Stable `code` values the UI maps to actions.
- 256 KiB JSON limit. Request IDs on every response. No stacks or secrets in responses or logs.

## Routes
| Area | Method & path | Notes |
|---|---|---|
| Health | `GET /health/live`, `GET /health/ready` | Ready probes the DB with a bound; returns 503 when the DB is down |
| Auth | `GET /auth/csrf` | Initializes the session and CSRF token |
| | `POST /auth/request-code` | Generic `202` plus opaque challenge ID; throttled by address and IP |
| | `POST /auth/verify-code` | Upserts the user, regenerates the session, refreshes CSRF |
| | `GET /auth/me`, `POST /auth/logout` | |
| Drafts | `POST /invitations` | `Idempotency-Key` required |
| | `GET /invitations` | Cursor pagination, stable for identical timestamps |
| | `GET /invitations/:id`, `PATCH /invitations/:id` | PATCH: `{ expectedRevision, templateKey, draft }` (whole bounded draft) → `{ id, revision, updatedAt }` |
| | `POST /invitations/:id/validate` | → issues `[{ step, path, message }]` |
| Media | `POST /invitations/:id/media` | 5-min presigned POST policy |
| | `POST /invitations/:id/media/:assetId/complete` | Queues processing |
| | media status and preview-URL endpoints | Owner only |
| Publish | `POST /invitations/:id/publish` | `expectedRevision` plus idempotency key → `{ slug, url, sequence, expiresAt }` |
| | `POST /invitations/:id/unpublish` | |
| | PIN set or rotate route | Separate, protected |
| Public | `GET /public/:slug` | Whitelisted live display, or a minimal locked or unavailable state |
| | `POST /public/:slug/unlock` | PIN → 2 h scoped grant |
| | `POST /public/:slug/rsvps`, `PATCH`, `GET` by receipt | Checks live status, access, toggle, deadline, events, size, rate limit, idempotency |
| | `POST /public/:slug/wishes`, `GET` (approved only) | |
| Owner responses | `GET /invitations/:id/rsvps` (+ CSV export, delete) | |
| | `GET /invitations/:id/wishes`, `PATCH` state, delete | |
| Guest links | owner create, list, revoke; guest token exchange (POST) | |
| Billing | `GET /offers`, `GET /invitations/:id/billing` | |
| | `POST /invitations/:id/orders` | Offer ID plus idempotency key only |
| | `POST /orders/:id/verify` | Owner only |
| Webhook | `POST /webhooks/razorpay` | Mounted before the JSON parser, raw-body HMAC, the only CSRF exception |

## Status codes
400 malformed · 401 sign-in required · 403 bad CSRF or guest access required · 404 unavailable (also for foreign IDs) · 409 stale revision (`REVISION_CONFLICT`) or conflicting replay · 413 too large · 422 field errors · 429 throttled with `Retry-After` · 503 transient.

## Retry rules
- Reads: bounded backoff.
- Create, publish, checkout, guest responses: after an uncertain result, retry with the **same key and same body**. Never change the body under the same key.
- Validation errors need explicit user action.
- On 409, the editor keeps local edits and offers *reload* or *copy my edits*.

## Editor autosave (P14)
800 ms debounce on valid changes, serialized writes, the newest edit queued during an in-flight save, flush before preview, warn on unsaved exit, never show "Saved" after a failure, no personal data in localStorage.
