# Lovaura — Business & Product Knowledge Base

This folder holds everything we know about **what** Lovaura is, **why** it exists, and **how** it will be built.
It contains no code. Read it before any build session and update it after every session.

> Source: "Lovaura Wedding Blueprint" PDF (80 pages, build guide dated 14 Dec 2026), plus our own review and decisions.

## How to use this folder

| When you need… | Open |
|---|---|
| The one-page picture of the product | [00-product/VISION.md](00-product/VISION.md) |
| Who buys, what they get, why they'd pay | [00-product/CUSTOMER-AND-OFFER.md](00-product/CUSTOMER-AND-OFFER.md) |
| What a guest sees and does | [00-product/GUEST-EXPERIENCE.md](00-product/GUEST-EXPERIENCE.md) |
| Exact field rules and limits | [01-requirements/WEDDING-FORM-SPEC.md](01-requirements/WEDDING-FORM-SPEC.md) |
| The test wedding used to check everything | [01-requirements/REFERENCE-SCENARIO.md](01-requirements/REFERENCE-SCENARIO.md) |
| Privacy, PIN, links, who can see what | [01-requirements/PRIVACY-AND-ACCESS.md](01-requirements/PRIVACY-AND-ACCESS.md) |
| Price, payment states, refunds | [01-requirements/PAYMENTS-POLICY.md](01-requirements/PAYMENTS-POLICY.md) |
| Tech stack and repo layout | [02-architecture/STACK.md](02-architecture/STACK.md) |
| Database tables and draft vs live rules | [02-architecture/DATA-MODEL.md](02-architecture/DATA-MODEL.md) |
| API routes, errors, retries | [02-architecture/API-CONTRACT.md](02-architecture/API-CONTRACT.md) |
| Environment variables and local setup | [02-architecture/ENVIRONMENT.md](02-architecture/ENVIRONMENT.md) |
| The 10 invitation designs | [03-templates/THEMES.md](03-templates/THEMES.md) |
| Milestones and timeline | [04-roadmap/MILESTONES.md](04-roadmap/MILESTONES.md) |
| All 65 build phases | [04-roadmap/PHASES.md](04-roadmap/PHASES.md) |
| How each build session runs | [04-roadmap/WORKFLOW.md](04-roadmap/WORKFLOW.md) |
| Launch gates and evidence sheet | [05-launch/RELEASE-CHECKLIST.md](05-launch/RELEASE-CHECKLIST.md) |
| Legal, compliance and business risks | [05-launch/GOVERNANCE-AND-RISKS.md](05-launch/GOVERNANCE-AND-RISKS.md) |
| Love Games (second product, not built yet) | [06-love-games/LOVE-GAMES.md](06-love-games/LOVE-GAMES.md) |
| Decisions made, and why | [DECISIONS.md](DECISIONS.md) |
| Unresolved questions for the founder | [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md) |
| What changed in this folder, and when | [CHANGELOG.md](CHANGELOG.md) |

## Rules for keeping this folder current

1. **After every build session**, add a line to [CHANGELOG.md](CHANGELOG.md) and tick the phase in [04-roadmap/PHASES.md](04-roadmap/PHASES.md).
2. **Any product or technical decision** goes in [DECISIONS.md](DECISIONS.md) with the reason.
3. **Anything that needs the founder's call** goes in [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md). Do not guess silently.
4. If code and these docs disagree, fix whichever is wrong. Do not leave the mismatch.
5. Never put secrets, `.env` contents, real guest data or real phone numbers here.
6. Engineering session state lives in `docs/BUILD_STATE.md` (under 40 lines, see [WORKFLOW](04-roadmap/WORKFLOW.md)). This folder is the long-lived "why and what".

## Current status

- **Stage:** Building. P01–P08 passed (2026-12-14): foundation plus owner sign-in (email code, sessions, CSRF). Next: P09 Sign-in UI.
- **Scope now:** Wedding invitations (P01–P65). Love Games is the next product and is out of scope for this build.
