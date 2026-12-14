# API Contract (base `/api/v1`)

## Envelope (P04, implemented)
- Code: `packages/contracts/src/http.ts` (schemas, `ERROR_CODES`), `apps/api/src/http/` (errors, respond, request-context, logger, validate, error-handler), `apps/web/lib/api-client.ts` (typed same-origin client).
- Success: `{ data, meta? }`. `204` has an empty body.
- Failure: `{ error: { code, message, fields?, requestId } }`. Stable `code` values the UI maps to actions.
- 256 KiB JSON limit. Request IDs on every response. No stacks or secrets in responses or logs.

## Routes
| Area | Method & path | Notes |
|---|---|---|
| Health | `GET /health/live`, `GET /health/ready` | Implemented. Ready runs `SELECT 1` with a 1.5 s bound → 200 `{data:{status:'ready',checks:{database:'ok'}}}` or 503 `NOT_READY` |
| Auth (implemented P07–P08) | `GET /auth/csrf` | Starts an anonymous session → `{data:{csrfToken}}` |
| | `POST /auth/request-code` | `{email}` → `202 {data:{challengeId, expiresInSeconds:600, resendAfterSeconds:60}}` for every address; 429 `RATE_LIMITED` + Retry-After; 422 bad email |
| | `POST /auth/verify-code` | `{challengeId, code}` → `{data:{user:{id,email}, csrfToken}}`; 400 `CODE_INVALID` (tries left) or `CODE_EXPIRED` |
| | `GET /auth/me`, `POST /auth/logout` | me → `{data:{user}}` or 401 `UNAUTHENTICATED`; logout → 204 (idempotent) |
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

## Unsafe requests (P08)
Every POST/PATCH/PUT/DELETE needs header `X-CSRF-Token` (from `/auth/csrf` or verify-code) and an allowed `Origin`; otherwise 403 `CSRF_INVALID`. Exception: `POST /webhooks/razorpay` (exact path, raw body).

## Status codes
400 malformed · 401 sign-in required · 403 bad CSRF or guest access required · 404 unavailable (also for foreign IDs) · 409 stale revision (`REVISION_CONFLICT`) or conflicting replay · 413 too large · 422 field errors · 429 throttled with `Retry-After` · 503 transient.

## Retry rules
- Reads: bounded backoff.
- Create, publish, checkout, guest responses: after an uncertain result, retry with the **same key and same body**. Never change the body under the same key.
- Validation errors need explicit user action.
- On 409, the editor keeps local edits and offers *reload* or *copy my edits*.

## Editor autosave (P14)
800 ms debounce on valid changes, serialized writes, the newest edit queued during an in-flight save, flush before preview, warn on unsaved exit, never show "Saved" after a failure, no personal data in localStorage.
