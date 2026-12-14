# Privacy and Access Model

## Who is who
| Actor | How identified | Can do |
|---|---|---|
| Owner (couple) | Email + 6-digit one-time code, server session | Create, edit, preview, pay, publish, unpublish, delete own invitations. See RSVPs, wishes, insights. |
| Guest (unlisted link) | Knows the URL | Read the live invitation, RSVP, submit a wish |
| Guest (PIN mode) | Unlock grant (2 h, scoped to that invitation and access version) | Same as above, after unlocking |
| Guest with greeting link | Opaque token in URL fragment, exchanged for a scoped session | Sees a personal greeting; still needs the PIN if PIN mode is on |
| Other owner | Logged in, different user | **Nothing** on others' invitations (always 404) |

## Rules
- Every owner query filters by **invitation ID AND authenticated owner ID**. A UUID alone never authorizes a read.
- Draft content is never served publicly, not even as a fallback.
- Public responses are an **explicit allowlist projection** (`DisplayWedding`). Canary tests put private values in every owner-only field and assert they never appear in JSON, HTML or links.
- Hidden contacts, owner email, payment data, storage keys and PIN digests are never in public output.
- Invitation pages: `noindex`, `no-referrer`, private `no-store`, generic social metadata, excluded from sitemaps.
- Photos are private in storage and delivered via **short-lived signed URLs** (about 5 minutes) after an access check.
- PIN: 6 digits, stored only as an **Argon2id digest**, throttled attempts, never in URLs, logs or analytics. Rotating it or unpublishing revokes all grants (access_version bump).
- RSVP edit capability: an opaque token in a scoped secure cookie, digest stored server-side. Only a receipt ID is kept on the device.
- Greeting links: token digest stored, full link shown only once at creation, fragment cleared from browser history, revocable.
- Insights: approximate open counts via a random per-open dedupe key. No fingerprints, no referrer URLs, short retention, can be disabled.
- Logs: request IDs; never codes, PINs, tokens, submitted content or connection strings.
- Sessions: HttpOnly, SameSite=Lax, Secure on HTTPS, 7-day max, no broad domain. CSRF token bound to the session plus an Origin check on all unsafe requests, including login. The only CSRF exception is the signed Razorpay webhook path.

## Honest limits (tell the couple)
- *Unlisted* means anyone with the link can open it.
- A shared PIN can be forwarded.
- External photo albums follow their own sharing settings.
- A signed photo URL works until its short expiry.
- Downloaded photos, QR cards and screenshots cannot be recalled.

## Lifecycle
- **Unpublish:** immediate revocation for new requests; old signed media links expire within the documented window.
- **Expiry:** enforced on every read, independently of the background worker.
- **Delete:** confirmed by the owner, access removed immediately, grants revoked, purge queued. Proposed 30-day recovery window. Cleanup jobs run dry-run first and protect every retained version's assets.
