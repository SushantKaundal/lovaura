# Wedding Form Specification (WeddingContentV1)

One versioned content contract (`WeddingContentV1`) is shared by all templates. It is validated with Zod in `packages/contracts`: a **permissive draft schema** (saves partial work) and a **strict publish schema** (gates publishing). Publish errors return `{ step, path, message }` so the UI can deep-link to the field.

All collections and asset references use stable UUIDs. Display strings are **plain text only** (no HTML). Preserve Unicode and internal spaces; trim on submit.

## Required to publish
- Two display names, 1–80 characters each.
- A recognized theme (template key).
- Exactly one **primary** event (used for the countdown and expiry checks).
- For the primary event: venue name, full location, valid start and IANA time zone.
- Every included ceremony: its own valid date and venue.
- Access mode: **unlisted** (default) or **PIN** (PIN mode requires a configured PIN).
- An active, paid entitlement whose validity covers the primary ceremony date.
- All referenced media ready and owned by this invitation. Selected music track still available.

## People and invitation (editor step 1, P15)
Prompt: *"Whose wedding are we celebrating?"* Show a live example of the display order.

| Field | Limit |
|---|---|
| Display names | 2 × 1–80 chars |
| Short names | 2 × optional, ≤30 chars |
| Optional pronouns or labels, name order | persisted |
| Family lines | up to 6 per side, ≤120 chars each |
| Host line | ≤180 |
| Blessing line | ≤180 |
| Invitation message | ≤600 |
| Hashtag | ≤60 |

## Schedule (P16)
- 1–12 ceremonies. Presets: Haldi, Mehendi, Sangeet, Wedding, Reception, plus custom labels.
- Each: stable ID, title ≤80, local start, optional end, IANA zone (default `Asia/Kolkata`), stored as UTC (Luxon), dress code, note.
- Duplicate, delete, reorder. Exactly one primary.
- Reject impossible local dates (DST gaps); prompt on ambiguous times. Changing the zone requires explicit confirmation of the wall time.
- Must handle a reception crossing midnight and two events on one day.

## Venues and travel (P17)
- Per event: venue ≤120, street address ≤300, city, optional coordinates, HTTPS Google Maps link (otherwise build an encoded search URL from the address), directions.
- "Copy venue to other events" is a one-time copy; afterwards each is edited independently.
- Invitation level: up to 2 help contacts, each with its own **visible** toggle (default hidden), hotel link, travel or accommodation notes ≤500, transport details.
- Reject non-HTTPS or malicious URL schemes. The server never fetches external URLs.

## Story and optional content (P18)
- Up to 8 story moments: title ≤80, optional date label ≤40, body ≤400, optional photo. Move up, move down, remove with undo. The whole story can be disabled.
- External album URL (warn that it follows its own sharing settings), closing note.
- RSVP: enabled toggle, deadline (must be before the primary event), party limit 1–10.
- Wishes: moderated wall toggle.

## Media (P19–P21)
- Slots: 1 cover, 2 portraits, story photos, gallery up to 20. The same asset can be reused in several slots.
- Per invitation: max **35** ready or pending photos, **280 MiB** input budget.
- Per file: JPEG, PNG or WebP, ≤8 MiB, ≤24 MP, single frame.
- Saved per use: asset ID, focal point, alt text.
- Processed to WebP 480, 960 and 1600 px (no upscaling), metadata and GPS stripped.

## Music (P22)
- One track ID from a curated, rights-cleared catalog, or *No music*. No user uploads.

## Guest response rules
- **Attending:** household name, count ≥1 (includes the respondent), at least one active event.
- **Declining:** count 0.
- **Wish:** name plus 1–400 chars, plain text, pending until approved.
- Guest contact details are private, owner-only.

## Confirmation / review screen (P31, P44)
- Group problems by editor step, each with an *Edit* link.
- Show what will be visible to guests (with a warning for public contacts), price, duration, exact expiry, media-consent confirmation.
- Preview is allowed with optional fields missing.
- Never require music, religious text, parents, a photo album or a public phone number.
