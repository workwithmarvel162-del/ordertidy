# Handover — 2026-12-18

## Finished
- MVP scaffold (`ce04794`), refined MVP (`51d4178`), eval retry (`164a3c7`), dependency upgrades (`53d441b`), and the Vercel function fix (`896a5ff`) on `main`.
- Live deployment fixed: `/api/extract` crashed with `FUNCTION_INVOCATION_FAILED` because the compiled ESM kept `.ts` import specifiers. Server-side imports now use `.js` specifiers. Verified live (200 extraction).
- Shared rate limiter: Upstash Redis with an atomic Lua check-and-increment (per-IP minute, per-IP day, global daily cap), configurable via env, in-memory limiter kept as a pre-check, fail-closed in production.
- Verified: `npm run typecheck`, `npm test` (52/52), `npm run build`.

## In progress
- Nothing uncommitted. Working tree is clean after the latest commit.

## Decisions
- Shared limits: 10/min/IP, 60/day/IP, 300/day global (all env-overridable). IPs are SHA-256 hashed before becoming Redis keys.
- Redis failures fail closed (503 `RATE_LIMIT_UNAVAILABLE`) in production instead of allowing unlimited paid requests.
- No user accounts: the endpoint is protected by rate limits, not login. Accounts stay a Phase 2 decision.
- Default Gemini model is `gemini-3.5-flash-lite`; skipped optional majors (React 19, Tailwind 4, Vite 8, TS 7).

## Watch out
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` must be set in Vercel or extraction returns 503. They are in local `.env.local` only.
- The Upstash token was shared in chat at one point; rotate it if that transcript is not private.
- No authentication on `/api/extract`; rate limits cap cost but do not identify users.
- Clipboard copy could not be verified in the in-app browser (permission denied); check on a real phone.

## Next
1. Add the Upstash env vars in Vercel and redeploy; then re-test extraction on the live site.
2. Optional: access-code gate or accounts if the link becomes public.
3. Optional modernisation: React 19, Tailwind 4, Vite 8, TypeScript 7 (one at a time, with full checks).

## Start the next session with
Read OrderTidy_Technical_PRD.md, docs/HANDOVER.md, and docs/security-review.md. Tell me in three lines where we are and what's next, then wait for me.
