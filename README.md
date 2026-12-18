# OrderTidy

OrderTidy is a mobile-first web app that turns messy customer order messages (pasted from WhatsApp or other messaging apps) into validated, human-reviewed preparation checklists and confirmation drafts.

## Documents
- Product Requirements: [OrderTidy_PRD.md](./OrderTidy_PRD.md)
- Technical Specification: [OrderTidy_Technical_PRD.md](./OrderTidy_Technical_PRD.md)

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure server environment variables:**
   Copy `.env.example` to `.env.local` and set your LLM key (kept server-side only; never prefix with `VITE_`):
   ```bash
   cp .env.example .env.local
   ```
   Supported `LLM_PROVIDER` values:
   - `gemini` (default model: `gemini-3.5-flash-lite`)
   - `openai` (default model: `gpt-4o-mini`)

3. **Start local development server (includes `/api/extract` middleware):**
   ```bash
   npm run dev
   ```

4. **Run typecheck, unit tests, and production build:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

5. **Run the 15-fixture AI extraction evaluation suite (requires `LLM_API_KEY`):**
   ```bash
   npm run eval:extract
   ```

## Architecture Highlights
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + Lucide icons.
- **API Endpoint:** `POST /api/extract` ([api/extract.ts](./api/extract.ts) & [src/server/extractHandler.ts](./src/server/extractHandler.ts)) with input validation, per-IP rate limiting, prompt-injection delimiting, and strict Zod output validation.
- **Deterministic Business Logic:** [src/domain/orderRules.ts](./src/domain/orderRules.ts) enforces confirmation blocking on critical issues, `needs_recheck` flags when orders are edited after preparation begins, and status transitions.
- **Local-First Persistence:** [src/storage/localStorageRepo.ts](./src/storage/localStorageRepo.ts) implements `OrderRepository` for browser `localStorage` with schema validation and partial corruption recovery.
