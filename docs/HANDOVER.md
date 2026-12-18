# Handover — 2026-12-18

## Finished
- MVP scaffold (`ce04794`) plus the refined MVP committed on top of it on `main`.
- Security fixes from docs/security-review.md: Gemini key sent via `x-goog-api-key` header, 16 KB request-body cap, trusted IP headers, Vercel security headers/CSP, safe server error logging.
- UX: Hour/Minute/AM-PM time dropdowns, item-notes input fix, separate Quantity/Unit labels, calendar reminders (`.ics` + Google Calendar) for confirmed orders.
- Verified this session: `npm run typecheck`, `npm test` (35/35), and `npm run build` all pass.

## In progress
- Nothing uncommitted. Working tree is clean after the latest commit.

## Decisions
- Default Gemini model is `gemini-3.5-flash-lite` (new API keys returned 404 on `gemini-2.5-flash`).
- Calendar reminders use `.ics` (`VALARM`) + Google Calendar URLs; browser apps cannot write OS alarms.
- `.env.local` holds a real Gemini key locally and is gitignored; never commit or paste it.

## Watch out
- `npm audit`: 3 runtime advisories (2 high) in `zod < 4.6.6` and `react-router-dom`; more in dev deps. Fixes are breaking majors.
- `/api/extract` is unauthenticated and rate-limits in memory only (resets on cold starts). Set a provider spending cap; add a shared limiter + auth before public launch.
- No mobile viewport walkthrough done yet (360–390px).

## Next
1. Run the live extraction eval: `npm run eval:extract` (needs `LLM_API_KEY`).
2. Mobile walkthrough: paste → extract → resolve issues → confirm → checklist → copy → refresh.
3. Then choose: dependency upgrades, shared rate limiting/auth, or new features.

## Start the next session with
Read OrderTidy_Technical_PRD.md, docs/HANDOVER.md, and docs/security-review.md. Tell me in three lines where we are and what's next, then wait for me.
