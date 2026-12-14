# Vision

## One sentence
Lovaura turns a couple's wedding details into a beautiful, mobile-first **wedding website invitation** that guests open from a WhatsApp link or QR code, with no app to install. Couples pay once to publish it.

## The bigger picture: a family of products
Lovaura is planned as a family of products for couples:

1. **Wedding Invitations** — the first product, and the one being built now (this blueprint, 65 phases).
2. **Love Games** — the second product, for couples or for guests. Not designed yet. See [../06-love-games/LOVE-GAMES.md](../06-love-games/LOVE-GAMES.md).
3. Later ideas (not committed): save-the-dates, anniversary pages, engagement invites, baby-shower invites. Each could reuse the same editor, template system, sharing, RSVP and payment base.

**Architecture implication:** build the invitation platform so its owner accounts, templates, publishing, sharing, media and billing can be reused by later products. Do not hard-code "wedding" into shared foundations where a neutral name costs nothing (see [../DECISIONS.md](../DECISIONS.md) D-004).

## What the product is
- A **private draft editor** where a couple fills in names, family, ceremonies, venues, story, photos and music, with autosave.
- A choice of **10 original designs** (themes). All use the same wedding data, so switching design never loses content.
- A **live preview** that shows exactly what guests will see.
- **One-time payment** (proposed INR 699 for 180 days) that unlocks publishing.
- **Publishing** creates an unchangeable live snapshot at one stable URL (`/i/<slug>`). Editing the draft never changes what guests see until the couple presses *Update live version*.
- **Sharing:** copy link, WhatsApp share text, printable QR code, and a downloadable card image (1080×1350).
- **Guest features:** open silently or with music, countdown, event cards with directions and *Add to calendar*, story, gallery, RSVP per household, moderated wishes (guestbook).
- **Owner dashboard:** RSVP totals per event, CSV export, wish moderation, approximate open counts, unpublish and delete.
- **Optional privacy:** an unlisted link by default; an optional shared 6-digit PIN; optional personal greeting links per household.

## What it is NOT (in this build)
- Not a native app. Guests never install anything.
- Not a guest-list or contact manager. No bulk SMS, WhatsApp or email sending on the couple's behalf.
- No user-uploaded music, no third-party streaming embeds.
- No guest photo uploads, no threaded chat, no automatic moderation.
- No subscriptions, renewals or promo codes at launch.
- No Love Games (next product).

## Product principles (from the blueprint)
1. **Draft and live are separate.** Guests only ever see a published snapshot. A draft never leaks.
2. **Mobile first.** It must work at 320–360 px wide, on slow mobile data, opened from WhatsApp.
3. **Nothing forced.** Music, religious text, parents' names, photo albums and a public phone number are always optional. Works for any family structure or religion.
4. **Privacy by default.** Contacts are hidden unless the couple marks them visible. Invitations are never indexed by search engines.
5. **Money is server-verified.** The browser's price or "payment succeeded" message is never trusted.
6. **One stable link.** A printed QR code keeps working through every edit and republish.
7. **Evidence over assumption.** Every phase is accepted only on checks that ran. Anything not tested on a real phone or real provider is marked UNVERIFIED.
