# Handover — 2026-12-18

## Finished
- MVP scaffold (`ce04794`) plus the refined MVP (`51d4178`) on `main`.
- Eval retry for transient provider 503/429 errors (`164a3c7`); live eval then scored 15/15.
- Security dependency upgrades: `zod` 4.6.7, `react-router-dom` 7.18.8, `vitest` 5.1.2. `npm audit` now reports **0 vulnerabilities**.
- Verified after upgrades: `npm run typecheck`, `npm test` (35/35), `npm run build`, and a browser routing smoke test (all routes, catch-all redirect, deep-link refresh, no console errors).
- Mobile walkthrough at 375px: no horizontal overflow on any screen; checklist/status persistence, `.ics` download, and the full paste → extract → review → confirm flow work.

## In progress
- Nothing uncommitted. Working tree is clean after the latest commit.

## Decisions
- Default Gemini model is `gemini-3.5-flash-lite` (new API keys returned 404 on `gemini-2.5-flash`).
- Calendar reminders use `.ics` (`VALARM`) + Google Calendar URLs; browser apps cannot write OS alarms.
- Kept Vite 6 (Vitest 5 supports it); skipped optional majors (React 19, Tailwind 4, Vite 8, TS 7) since they are not security-driven.

## Watch out
- `/api/extract` is unauthenticated and rate-limits in memory only (resets on cold starts). Set a provider spending cap; add a shared limiter + auth before public launch.
- Clipboard copy could not be verified in the in-app browser (permission denied); the app's failure message works. Check on a real phone.

## Next
1. Shared rate limiting / auth decision before public launch, or deploy the MVP and test on a real phone.
2. Optional modernisation: React 19, Tailwind 4, Vite 8, TypeScript 7 (one at a time, with full checks).

## Start the next session with
Read OrderTidy_Technical_PRD.md, docs/HANDOVER.md, and docs/security-review.md. Tell me in three lines where we are and what's next, then wait for me.
