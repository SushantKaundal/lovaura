# Build Workflow (how every session runs)

## One phase per chat
1. Start a **fresh chat** for each phase.
2. Message pattern:
   > Read `business/README.md`, `docs/BUILD_STATE.md` and the phase **Pxx** in `business/04-roadmap/PHASES.md` (full text: PDF page xx+13). Implement only Pxx, run its checks, update BUILD_STATE and the business folder, then stop.
3. Claude inspects only relevant files, preserves existing work, and does not start the next phase.

> The PDF refers to `lovaura-plan/BRIEF.md`, `lovaura-plan/phases/Pxx.md` and `REFERENCE.md`. Those files were never supplied; **this `business/` folder replaces them** (BRIEF = VISION + STACK, REFERENCE = WEDDING-FORM-SPEC + PAYMENTS-POLICY).

## After each session (founder)
- Review `git diff` and test output.
- Run any check that needs a real phone, real credentials or an external service yourself.
- Commit a checkpoint, e.g. `git add <files>` then `git commit -m "P01 workspace baseline"`.

## If stuck
- Keep the same phase number. Ask for only the first failing test, the smallest log excerpt, and the next change.
- Split a large phase into **Pxx-A** (Build 01) and **Pxx-B** (Build 02). Run the final checks before moving on.
- Recovery prompt template:
  > Continue Pxx only. Read BUILD_STATE.md and Pxx. Reproduce the failing case with synthetic data. Add a regression test, fix the narrowest cause, rerun the failed check. Do not redesign or start Pxx+1.

## docs/BUILD_STATE.md (under 40 lines)
Last passed phase · branch · key paths · contract changes · commands run with exit codes · unresolved issues · next phase. Archive older notes in `docs/history/`. **Never** include tokens, `.env` contents, real guest data or full logs.

## Evidence standard
- Record commands, exit codes, browser widths, and one sentence per manual check (e.g. "Tab A saved revision 8. Tab B received 409 and kept its text.").
- Never report a command as run if it was only suggested.
- Mocks prove application behavior. Real delivery, provider onboarding, real-device behavior, staging HTTPS and live readiness are marked **UNVERIFIED** until proven.
- PASS only if the checks actually passed.

## Definition of done (per phase)
One reviewable result, plus tests, a short explanation of what changed, the business folder updated, and a recorded next step.
