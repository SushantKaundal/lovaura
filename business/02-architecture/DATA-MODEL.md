# Data Model

All timestamps UTC. Money is integer paise.

## Identity
- **users**: `id` (UUID), `email` (normalized, unique), `verified_at`, `created_at`.
- **sessions**: `sid`, `user_id` (nullable FK, revoke-all), `data` JSONB, `expires_at`. Own express-session store (D-017). Holds the user ID or scoped guest grants.
- **login_challenges**: `id`, `email`, `code_hmac`, `expires_at` (10 min), `attempts` (max 5), `consumed_at`, `invalidated_at`, `created_at`. Resend invalidates earlier challenges. Consumed under a transaction lock, so of two simultaneous valid submissions only one wins.

- **rate_limit_counters**: `bucket` (rule + HMAC of subject), `window_start`, `hits`, `expires_at` (D-018).
- Implemented in migrations `0002-owner-identity` and `0003-rate-limits`.

## Invitations: draft vs live
- **invitations**: `id`, `owner_id` (FK), `slug` (unique, stable, random suffix), `draft` (JSONB, WeddingContentV1), `schema_version`, `template_key`, `revision` (compare-and-swap counter), `access_mode` (unlisted | pin), `pin_digest` (kept apart from content), `access_version` (bump to revoke grants), `published_version_id` (nullable live pointer), `unpublished_at`, `deleted_at`, timestamps. Index: `(owner_id, updated_at)`.
- **invitation_versions** (immutable): `invitation_id`, `sequence` (unique per invitation), `schema_version`, `template_key`, `snapshot` (JSONB), `published_at`, parent relationship preserved.

## Media
- **media_assets**: `invitation_id`, owner, random `staging_key`, `variant_keys` (480/960/1600 WebP), declared and actual bytes, dimensions, `status` (reserved → uploaded → queued → ready | failed), lease info, timestamps.
- **version_assets**: join that protects every asset used by a retained published version.
- Storage keys never appear in wedding JSON. Asset IDs resolve to temporary URLs after an access check. A writable staging key is never reused as a live image.

## Guests
- **rsvps**: `invitation_id`, random public `receipt_id`, `edit_token_digest`, household name, optional contact, answer, party size, event IDs plus saved event labels and version (for historic totals), timestamps. Index: `(invitation_id, created_at)`.
- **wishes**: `invitation_id`, display name, body, `state` (pending | approved | hidden | rejected), timestamps.
- **guest_links**: `invitation_id`, `token_digest`, household label, `revoked_at`.
- **idempotency_records**: `scope`, `key`, `body_hash`, `result_ref`, `expires_at`. A reused key with a different body is rejected with 409.
- Guest records reference the invitation, not the live pointer, so they survive republishing.

## Money and jobs
- **offers** (catalog): ID, amount paise, currency, duration days, mode.
- **orders**: one intended price, local receipt, provider order ID, state (reserved | created | unknown | pending | paid | failed), mode. Can have several payment attempts.
- **payments**: unique by (provider, payment ID), status, amount, currency.
- **entitlements**: `invitation_id`, `valid_from`, `valid_until`, `source` (payment ID or test fixture), `revoked_at`. Production rejects test grants.
- **provider_events**: unique provider event ID, minimal payload, received time, processing state (inbox).
- **jobs**: `type`, `state`, `next_attempt_at`, `attempts`, `lease_until`.
- **open_metrics**: daily aggregates per invitation, short-lived dedupe keys.

## The critical publish transaction (P29)
1. Lock the invitation row.
2. Compare the expected revision.
3. Verify owner, access setup (PIN set if PIN mode), strict content validation, theme, music availability.
4. Verify an active entitlement covering the primary ceremony date.
5. Validate all referenced media are ready and owned.
6. Insert the immutable snapshot (next sequence) and attach its assets.
7. Move `published_version_id`. Commit.

Any failure rolls back everything; the previous live version stays. Same idempotency key gives exactly one version. **Provider calls never happen inside DB locks.**
