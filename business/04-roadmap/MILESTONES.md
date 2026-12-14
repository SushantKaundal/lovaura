# Milestones

| Milestone | Phases | Outcome | Business check |
|---|---|---|---|
| **M1: Private draft** | P01–P18 | Couple signs in, starts a private invitation, fills in every field, resumes later. | Review the form on a real phone **before** investing in theme artwork. |
| **M2: First polished preview** | P19–P28 | Real photos, music choice, full guest renderer, Royal Rajasthan theme, live preview, template catalog. | Show a realistic demo to **5 couples**; watch them complete the form unassisted. |
| **M3: Working single-theme product** | P29–P44 | Publish, public link, PIN, WhatsApp and QR sharing, RSVP, wishes, sandbox Razorpay checkout. | Public sales stay **disabled**. The dev entitlement fixture is for tests only. |
| **M4: Full customer product** | P45–P58 | 9 more themes (10 total), household greetings, card export, insights, expiry and deletion, storefront and policies. | All 10 demos work without login. Policies drafted (not yet approved). |
| **M5: Release engineering** | P59–P65 | E2E journey suite, accessibility and performance, access audit, containers, staging, backups and alerts, go/no-go. | Launch only as an **invited pilot**, with explicit owner authorization. |

## Timeline estimate (from blueprint)
- 65 sessions plus fixes. At 5 accepted sessions a week, that is **about 13 weeks** before contingency.
- Add **2–4 weeks** for review, artwork, provider onboarding (Razorpay KYC, SMTP domain), and real-device testing.
- **Reforecast after P05** using actual velocity (done below).

## Reforecast after P05 (2026-12-14)
- **Actual:** P01–P05 (the whole foundation) were built and verified in one day, in 2 working sessions.
- Foundation phases are lighter than feature phases. The editor, payments and themes will be slower, and each phase now also has to keep the CI suite green.
- **Assumption:** 2–3 accepted phases per working day while the founder reviews daily. That gives roughly **4–6 weeks of build time** for P06–P65 at 5 days a week, instead of 13.
- **The real bottleneck is now outside the code.** Razorpay KYC, the email domain (SPF, DKIM, DMARC), theme artwork and fonts, real-phone testing and legal review still add **2–4 weeks**, so start them now. Claude usage limits also cap how many phases fit in a day.
- **New estimate:** a pilot-ready product in about **7–10 weeks** from today, if Q1, Q2 and Q7 are answered before P06–P07.

## External dependencies to start early (long lead time)
- Razorpay business account and KYC (test keys first, live keys later).
- Transactional email provider plus domain SPF, DKIM and DMARC (OTP emails must not land in spam).
- Domain name and hosting (S3-compatible storage, a VPS or cloud for Compose).
- Font licenses and any illustration work for themes.
- Music rights for the catalog (or launch with "No music" plus a few clearly licensed tracks).
- Legal review of terms, privacy, refunds.
