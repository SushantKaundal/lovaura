# Reference Scenario: the synthetic test wedding

This fictional wedding is the golden test fixture. Every relevant phase checks against it. Never replace it with real people's data.

## Couple
- **Aarav Mehta & Meera Kaur**, theme **Royal Rajasthan** (`royal-v1`).
- Invitation message: *"Together with our families, we would love to celebrate with you."*
- 1 cover photo, 2 story photos, **no song**.
- Family phone saved with **visibility off**, so it must never appear publicly.

## Events
| Event | Local | Stored UTC | Venue (fictional) | Notes |
|---|---|---|---|---|
| Mehendi | Fri 12 Feb 2027, 16:00 IST | `2027-02-12T10:30:00Z` | Rose Courtyard, 12 Garden Lane, Jaipur | Dress code "Wear something colourful" (this event only). Can be added to calendar separately. |
| Wedding (**primary**) | Sat 13 Feb 2027, 18:30 IST | `2027-02-13T13:00:00Z` | Amber Hall, 8 Lake Road, Jaipur | The countdown targets this instant, even for guests abroad. |

## What guests see
Silent opening available. Names, date, greeting, story, individual event cards, directions, gallery, RSVP deadline, approved wishes, closing note.
**Absent:** music control, private phone, empty headings, owner navigation.

## RSVP arithmetic (the dashboard must show exactly this)
- Household A accepts for **2** (Mehendi + Wedding).
- Household B accepts for **4** (Wedding only).
- Household C **declines** (count 0).
- Dashboard: **3 responses, 2 accepting households, 6 attending people, 1 decline.**
- Mehendi total = **2** (only household A).

## The decisive edit test (draft vs live)
1. The couple corrects *Amber Hall* to *Amber Terrace* in the draft.
2. The draft preview changes immediately.
3. A fresh guest tab **still shows Amber Hall**.
4. After *Update live version*, the **same printed QR** opens and shows Amber Terrace.
5. Existing RSVPs stay attached to the unchanged event ID.

If this test fails, the core promise of the product is broken.
