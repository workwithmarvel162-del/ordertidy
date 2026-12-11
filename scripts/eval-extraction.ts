import 'node:process';
import { handleExtractRequest } from '../src/server/extractHandler.ts';
import { SlidingWindowRateLimiter } from '../src/server/rateLimiter.ts';
import { EVAL_FIXTURES } from './eval-fixtures.ts';

async function main() {
  if (!process.env.LLM_API_KEY) {
    console.error('Set LLM_API_KEY in your environment before running eval:extract.');
    process.exit(1);
  }

  const limiter = new SlidingWindowRateLimiter(100, 500);
  let passed = 0;
  let failed = 0;

  for (const fixture of EVAL_FIXTURES) {
    const res = await handleExtractRequest(
      { text: fixture.input, timezone: 'Africa/Accra' },
      { clientIp: 'eval-runner', rateLimiter: limiter }
    );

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
