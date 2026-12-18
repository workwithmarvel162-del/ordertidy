import 'node:process';
import { handleExtractRequest, type HandlerResult } from '../src/server/extractHandler.ts';
import { getRateLimitConfig } from '../src/server/rateLimitConfig.ts';
import { SlidingWindowRateLimiter } from '../src/server/rateLimiter.ts';
import { ExtractionRateLimiter } from '../src/server/sharedRateLimiter.ts';
import { EVAL_FIXTURES, type EvalFixture } from './eval-fixtures.ts';

/**
 * Provider outages (503) and free-tier quota (429) are transient and say
 * nothing about extraction quality, so retry those with backoff. The
 * production endpoint stays single-call by design.
 */
const RETRYABLE_ERROR_CODES = new Set(['EXTRACTION_FAILED', 'RATE_LIMITED', 'AI_TIMEOUT']);
const MAX_ATTEMPTS = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function extractWithRetry(
  fixture: EvalFixture,
  limiter: ExtractionRateLimiter
): Promise<HandlerResult> {
  for (let attempt = 1; ; attempt += 1) {
    const res = await handleExtractRequest(
      { text: fixture.input, timezone: 'Africa/Accra' },
      { clientIp: 'eval-runner', rateLimiter: limiter }
    );

    const errorCode = 'error' in res.body ? res.body.error.code : null;
    if (attempt >= MAX_ATTEMPTS || errorCode === null || !RETRYABLE_ERROR_CODES.has(errorCode)) {
      return res;
    }

    const retryAfterSeconds =
      'error' in res.body ? res.body.error.retry_after_seconds : undefined;
    const delayMs =
      errorCode === 'RATE_LIMITED'
        ? Math.min(65_000, Math.max(5_000, (retryAfterSeconds ?? 60) * 1000))
        : 2_000 * attempt;

    console.warn(
      `  [retry] [${fixture.id}] ${errorCode} on attempt ${attempt}/${MAX_ATTEMPTS}; retrying in ${Math.round(delayMs / 1000)}s...`
    );
    await sleep(delayMs);
  }
}

async function main() {
  if (!process.env.LLM_API_KEY) {
    console.error('Set LLM_API_KEY in your environment before running eval:extract.');
    process.exit(1);
  }

  // Eval runs must not consume the production shared budget, so the shared store is disabled.
  const limiter = new ExtractionRateLimiter({
    config: getRateLimitConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv),
    localLimiter: new SlidingWindowRateLimiter(100, 500),
    sharedStore: null,
  });
  let passed = 0;
  let failed = 0;

  for (const fixture of EVAL_FIXTURES) {
    const res = await extractWithRetry(fixture, limiter);

    const errors: string[] = [];
    if (res.status !== fixture.expectStatus) {
      errors.push(`Expected HTTP ${fixture.expectStatus}, got ${res.status}`);
    }

    if (res.status === 200 && 'extraction' in res.body && fixture.checks) {
      const dto = res.body.extraction;
      const c = fixture.checks;

      if (c.expectedFulfillmentType && dto.fulfillment.type !== c.expectedFulfillmentType) {
        errors.push(
          `Expected fulfillment.type=${c.expectedFulfillmentType}, got ${dto.fulfillment.type}`
        );
      }
      if (c.expectedNullRequestedDate && dto.fulfillment.requested_date !== null) {
        errors.push(
          `Expected requested_date=null for ambiguous date, got ${dto.fulfillment.requested_date}`
        );
      }
      if (c.mustNotHaveQuantity && dto.items.some((i) => i.quantity !== null)) {
        errors.push('Expected null quantities when quantity was omitted');
      }
      if (
        c.expectedQuantity !== undefined &&
        !dto.items.some((i) => i.quantity === c.expectedQuantity)
      ) {
        errors.push(`Expected an item with quantity=${c.expectedQuantity}`);
      }
      if (
        c.mustContainVariant &&
        !dto.items.some((i) => i.variant?.toLowerCase().includes(c.mustContainVariant!))
      ) {
        errors.push(`Expected variant containing "${c.mustContainVariant}"`);
      }
      if (c.mustFlagConflict && !dto.issues.some((i) => i.type === 'conflict')) {
        errors.push('Expected a conflict issue to be flagged');
      }
    }

    if (errors.length === 0) {
      passed += 1;
      console.log(`PASS [${fixture.id}] ${fixture.description}`);
    } else {
      failed += 1;
      console.error(`FAIL [${fixture.id}] ${fixture.description}: ${errors.join('; ')}`);
    }
  }

  console.log(`\nSummary: ${passed}/${EVAL_FIXTURES.length} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void main();
