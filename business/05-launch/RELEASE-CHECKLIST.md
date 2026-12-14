# Release Checklist (Appendix A: Release Evidence Sheet)

Copy into the release ticket. Each row: **STATUS** (PASS / FAIL / UNVERIFIED) · **OWNER** · **EVIDENCE**. A blocked critical item means **HOLD**.

| Gate | What must be shown | Status | Owner | Evidence |
|---|---|---|---|---|
| Customer journey | New account → template → save → resume → preview → test payment → publish → edit. Redacted recording plus release version. | | | |
| Guest journey | Scan a **printed** QR on Android **and** iPhone. Silent opening, directions, calendar, RSVP, wishes over **mobile data**. | | | |
| Privacy | Owner isolation, locked metadata, stale PIN denied, disabled links, signed photo expiry, deletion. | | | |
| Financial integrity | Sandbox payment, verified webhook, replay, delayed capture. Chosen offer plus approver. | | | |
| Production operations | Restore duration, backup age, last staging rollback, alert contact, DNS and TLS checks, separate test and live settings. | | | |
| Content and support | Approved media, terms, retention, support route, refund handling, a tested way to pause new purchases. | | | |
| **Decision** | GO or HOLD, date, accountable owner, release tag, unresolved issues. | | | |

## Performance targets (P60)
Initial transfer < 1.5 MiB before audio · LCP < 2.5 s · CLS < 0.1 · fixed mobile profile, 3 runs, median recorded · only the selected theme loads · no audio before a tap.

## Pilot rollout (P65)
Small invited pilot · version IDs · preflight probes · monitoring periods · **payment pause switch** · escalation contact · previous working release ready for rollback · explicit owner authorization for real money and deployment.
