# Governance, Compliance and Risks

## Must be approved before launch (with professional review, recording who approved and when)
Final terms · privacy disclosures · cancellation and refund handling · support address · **music rights** · photo-upload permission · data retention. The technical plan is not legal clearance.

## Gaps we added (not in the PDF; verify with a professional)
| Topic | Why it matters | Suggested handling |
|---|---|---|
| **GST invoicing** | Selling a digital service in India needs GST-compliant invoices once registered | Generate an invoice per captured payment; collect buyer state; confirm GST registration status |
| **India DPDP Act 2023** | Personal data of couples and guests (names, phones, RSVPs) | Consent text, purpose limitation, deletion on request, grievance contact; map to retention in P57 |
| **Razorpay onboarding** | KYC, website policy pages and a business category are required before live keys | Start early. P58 policy pages are needed for approval. |
| **Email deliverability** | OTP emails in spam block sign-in | Transactional provider, SPF, DKIM, DMARC, a sender domain |
| **Music licensing** | Background songs need public-performance or sync rights | Launch with "No music" plus royalty-free or commissioned tracks with rights records |
| **Fonts and artwork** | Theme visuals must be original or licensed | Self-host licensed fonts; keep a license record per theme |
| **Abuse and reporting** | Public wish walls and pages can be misused | Report page (P58), owner moderation, takedown process |

## Key risks
| Risk | Impact | Mitigation |
|---|---|---|
| Scope is large (65 sessions, about 13–17 weeks) | Slow time to revenue | Validate at M1 and M2 with real couples; consider a pilot after M3 with one theme (see OPEN-QUESTIONS) |
| Email-only login for an Indian, WhatsApp-first audience | Sign-up friction | Consider phone OTP or Google sign-in later (open question) |
| Draft leaks to the public | Trust destroyed | Allowlist projection plus canary tests (P23) plus access matrix (P61) |
| Double charges or missed grants | Money and support load | Idempotent settlement, webhook inbox, reconciliation, review queue |
| Theme quality not "premium" enough | Weak conversion | Founder visual review per theme; real-device screenshots |
| Wedding season peaks (Oct–Feb in India) | Load spikes, support load | Measure before scaling; payment pause switch; status page |
| Price too low or high | Revenue | INR 699 is proposed only; test in pilot |
