# Guest Experience (what the published invitation does)

Order of sections a guest scrolls through. Any empty section is hidden entirely: never show an empty heading.

1. **Opening scene** (P24): couple's names, date, cover photo, primary venue. Buttons: *Open invitation* (with music if chosen) and *Open silently*. Skip button. Keyboard and focus friendly. Reduced-motion respected.
2. **Countdown** to the primary ceremony's absolute UTC start, correct for guests in any timezone. Switches to a celebration message at zero. Never negative.
3. **Music control** (P22): only starts after a tap. Play, pause, mute. If the browser blocks playback, content still works. The full song is not downloaded on first load.
4. **Greeting and family** (P15/P26): invitation message, host and blessing lines, family lines per side, optional per-household greeting (P54).
5. **Events** (P25): one card per ceremony with date, local time and zone, venue, address, *Copy address*, *Directions* (Google Maps link), dress code, note, *Add to calendar* (.ics per event), visible contacts.
6. **Travel** (P17): hotel link, accommodation and transport notes, visible help contacts.
7. **Story** (P26): up to 8 milestones with optional photos.
8. **Gallery** (P26): up to 20 photos, lazy-loaded, accessible lightbox (next, previous, Esc, swipe). Optional external album link.
9. **RSVP** (P35): deadline shown in the wedding timezone. Name, attending or declining, party size (includes the respondent), which events, optional contact. Can edit later on the same device.
10. **Wishes** (P38): name and message (1–400 chars). Shown only after the couple approves.
11. **Closing note** (farewell).

## What a guest must never see
- Draft content, owner navigation, hidden phone numbers, owner email, payment data, storage keys, PIN digests.
- Other households' RSVPs.
- Unapproved wishes.
- An empty heading or broken section.

## Link states a guest can hit
| State | What they see |
|---|---|
| Published, unlisted | Full invitation |
| Published, PIN mode, not unlocked | Minimal locked screen (no names in metadata, no images) |
| Unpublished, expired, deleted, unknown slug | A neutral "This invitation is unavailable" page |
| Personal greeting link (`#token`) | Same invitation plus "Dear Sharma family"; never bypasses the PIN |
