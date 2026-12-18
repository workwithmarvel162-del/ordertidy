# Security review: OrderTidy

2026-12-18 · Standard mode · Stage: Weekend MVP prototype (no accounts or payments yet; local browser storage + live Gemini API key in `.env.local`) · Read all server, schema, storage, config, and page files; ran `npm audit`, typecheck, unit tests, production bundle scan, and Git history scan.

> A focused security self-check of the code and configuration, not a penetration test or a guarantee. Fixing these makes the app much harder to abuse; it doesn't make it unhackable.

## Summary
The core architecture keeps the LLM API key server-side and validates all extracted JSON with Zod before rendering, with no secrets found in Git history or the compiled browser bundle. The main risks are that `/api/extract` is an unauthenticated AI endpoint whose in-memory rate limiter resets across serverless cold starts (leaving your AI billing exposed to abuse), and the Gemini API key is currently passed in the request URL query string where an error log could expose it.

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 2 |
| Medium | 3 |
| Low | 2 |

## Fix first

### 1. In-memory rate limit resets on serverless instances & unauthenticated AI endpoint — High *(Partly mitigated)*
- **Where:** `src/server/rateLimiter.ts:13`, `src/server/extractHandler.ts:18`, `src/server/httpRequest.ts:80-104`
- **The attack:** `SlidingWindowRateLimiter` stores IP timestamps in a local `Map` in process memory. While `getTrustedClientIp` now prefers Vercel-controlled `x-vercel-forwarded-for` / `x-real-ip` headers (blocking trivial `x-forwarded-for` spoofing), serverless cold starts and horizontal scaling still reset per-container memory counters, and `/api/extract` has no authentication yet.
- **Why it matters:** Every request calls your paid LLM API (`gemini-3.5-flash-lite` or `gpt-4o-mini`), so automated abuse across cold starts can still run up API costs.
- **Remaining fix:** Set a hard daily/monthly spending cap in your Google AI Studio / OpenAI billing settings right away; before public launch, back the limiter with a shared store (e.g., Upstash Redis / Vercel KV) and require user sign-in.
- **Check it's fixed:** Verify your provider billing cap is active, send 11 rapid requests from a single client against the deployed `/api/extract` endpoint, and confirm request 11 returns HTTP `429` (`RATE_LIMITED`).

### 2. Known advisories in `zod` and `react-router-dom` (`npm audit`) — High
- **Where:** `package.json:20-21`, `package-lock.json`
- **The attack:** `npm audit` reported 9 vulnerabilities (4 moderate, 2 high, 3 critical), including `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`: memory exhaustion on oversized collections) and `react-router` / `react-router-dom` (`GHSA-wrjc-x8rr-h8h6`, `GHSA-337j-9hxr-rhxg`, `GHSA-7m2v-44vx-v55w`, `GHSA-x8j4-g9rr-8j87`), plus dev-only `vitest` / `tinypool` / `esbuild` advisories.
- **Why it matters:** `zod` validates untrusted JSON sent to `/api/extract`, and `esbuild <=0.24.2` (`GHSA-67mh-4wv8-2f99`) lets third-party websites read responses from a running local Vite dev server.
- **Fix:** Keep the Vite dev server stopped when not actively testing; evaluate upgrading `zod` (v4), `react-router-dom` (v7), and `vitest`/`vite` (breaking major updates—re-run full tests and build afterward).
- **Check it's fixed:** Run `npm audit` and verify runtime dependencies (`zod`, `react-router-dom`) have zero high/critical advisories.

## Other findings

### 3. Gemini API key passed in URL query string and `err.message` logged — Medium **(Fixed)**
- **Where:** `src/server/llmProvider.ts:150-158`, `src/server/extractHandler.ts:188`
- **Status:** Fixed — `callGemini` now sends the key via the `x-goog-api-key` HTTP request header with no `key=` query parameter in the URL. Verified with unit test (`src/__tests__/extractHandler.test.ts`) and live Gemini API call (`200 OK`).

### 4. Request body buffered without byte-size cap — Medium **(Fixed)**
- **Where:** `src/server/httpRequest.ts:21-74`, `api/extract.ts:44-63`, `vite.config.ts:36-65`
- **Status:** Fixed — `readJsonBodyWithLimit` enforces a `16 KB` (`MAX_REQUEST_BODY_BYTES`) limit on both `content-length` and streamed chunks before `JSON.parse`, returning HTTP `413` (`PAYLOAD_TOO_LARGE`) on oversized requests. Verified via unit tests in `src/__tests__/httpRequest.test.ts`.

### 5. Unauthenticated `OPTIONS` / missing explicit CORS policy — Medium
- **Where:** `api/extract.ts:9-13`
- **The attack:** Currently no `Access-Control-Allow-Origin` header is set (so browser same-origin policy blocks cross-site reads), though `OPTIONS` returns `204` unconditionally. Direct `curl`/server-to-server callers can still invoke `POST /api/extract` without origin checks.
- **Why it matters:** Clarifying origin rules prevents accidental wildcard CORS (`*`) if headers are added later.
- **Fix:** Explicitly reject disallowed `Origin` headers or keep strict same-origin only; avoid adding `Access-Control-Allow-Origin: *`.
- **Check it's fixed:** Send a `POST /api/extract` with `Origin: https://evil.example` and verify no `Access-Control-Allow-Origin` header is returned.

### 6. Missing HTTP security headers in deployment config — Low **(Fixed)**
- **Where:** `vercel.json:3-29`
- **Status:** Fixed — Added `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and a strict `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`) across `"/(.*)"`. Verify live headers in browser DevTools after deploying to Vercel.

### 7. Plaintext customer PII in browser `localStorage` — Low
- **Where:** `src/storage/localStorageRepo.ts:11-23`
- **The attack:** Customer names, phone numbers, and delivery addresses persist unencrypted in `localStorage` (`ordertidy_v1_store`) until deleted. Anyone with access to the unlocked device/browser profile can read them.
- **Why it matters:** Customer phone numbers and addresses are sensitive personal data (already disclosed in UI + PRD, with delete/clear-all controls implemented).
- **Fix:** Acceptable for single-user weekend prototype with synthetic/consented data; before storing real customer data across devices, migrate to Supabase PostgreSQL with Auth and Row Level Security (`OrderTidy_Technical_PRD.md` Section 4.3).
- **Check it's fixed:** Confirm "Clear all saved orders on this device" removes `ordertidy_v1_store` from browser storage.

## Already done well
- **Secret isolation:** `.gitignore:3-5` ignores `.env`, `.env.local`, and `.env.*.local`; Git history (`ce04794`) contains no `.env.local`; scanning `dist/assets/index-Cdlga8Ff.js` found zero occurrences of `LLM_API_KEY`, `AIza`, or `generativelanguage`.
- **Prompt injection boundary & schema validation:** `src/server/prompt.ts:24-34` escapes `</customer_message>` tags and isolates pasted text; `src/server/extractHandler.ts:91-92` validates all LLM JSON output with strict Zod `ExtractionDTOSchema` before returning it.
- **No XSS sinks or raw SQL:** Scanning `src/` and `api/` found zero `dangerouslySetInnerHTML`, `innerHTML`, or raw SQL strings; React renders all customer text as escaped text nodes.
- **Fail-safe client error handling:** `src/server/extractHandler.ts:147-201` returns safe generic messages to the browser and preserves pasted user text on failure.

## Worth checking
- **Review `confirmed_time` clearing behavior (`src/pages/ReviewOrderPage.tsx:433-444`):** Fixed — clearing the Hour dropdown now clears both `confirmed_time` and `requested_time` so confirming or saving a draft keeps the time unset.

## Not checked
- **Live Vercel deployment settings & billing caps:** Hosting environment variables, HTTPS/HSTS headers, and Google AI Studio spending limits are outside the local codebase—check them directly in your Vercel and Google AI Studio dashboards.
- **Phone browser walkthrough:** No automated headless browser UI test was run on `360px`–`390px` viewports after the latest edits (see manual checklist in chat).

## Keys to rotate
- None exposed in code, bundle, or Git history. Ensure `.env.local` stays untracked and never paste `LLM_API_KEY` into chat, logs, or screenshots.
