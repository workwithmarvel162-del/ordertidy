# Handover — 2026-12-19

## Finished
- Core MVP, deploy fix, shared Upstash rate limiting (`9edf052`) on `main`.
- Visual refresh: warm layered canvas, refined tokens/shadows, status dots, progress bars, segmented filters and fulfillment selector, quieter button hierarchy, seamless hairline sections instead of card stacks.
- New brand mark (original B stack) in the header and `public/icon.svg`.
- "Send Customer Message" share sheet: copy, native share (when supported), WhatsApp deep link with normalized phone; `src/domain/messaging.ts` + tests.
- Verified: typecheck, 57/57 tests, build, and browser walkthrough at desktop and 375px.

## In progress
- Nothing uncommitted after this commit.

## Decisions
- Keep the existing Tailwind component stack (no shadcn install).
- No user accounts; rate limits protect the paid endpoint.
- Default Gemini model is `gemini-3.5-flash-lite`.

## Watch out
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` must be set in Vercel; production fails closed (503) without them.
- Rotate the Gemini key and Upstash token that were shared in chat/logs.
- No auth on `/api/extract`; limits cap cost but do not identify users.
- Clipboard copy cannot be verified in the in-app browser (permission denied).

## Next
1. Rotate exposed secrets and redeploy.
2. Test the share sheet on a real phone (native share + WhatsApp).
3. Optional: access-code gate or accounts if the link becomes public.

## Start the next session with
Read OrderTidy_Technical_PRD.md, docs/HANDOVER.md, and docs/security-review.md. Tell me in three lines where we are and what's next, then wait for me.
