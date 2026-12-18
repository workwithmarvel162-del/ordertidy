import { generateId } from '../domain/id.js';
import {
  ExtractionDTOSchema,
  ExtractRequestSchema,
  MAX_ORDER_TEXT_LENGTH,
  normalizeRawExtraction,
  type ExtractErrorResponse,
  type ExtractSuccessResponse,
} from '../shared/schemas.js';
import {
  EnvLLMProvider,
  ProviderNotConfiguredError,
  ProviderTimeoutError,
  type LLMProvider,
} from './llmProvider.js';
import {
  createDefaultExtractionRateLimiter,
  type ExtractionRateLimiter,
} from './sharedRateLimiter.js';

const defaultRateLimiter = createDefaultExtractionRateLimiter();

export interface HandlerResult {
  status: number;
  headers?: Record<string, string>;
  body: ExtractSuccessResponse | ExtractErrorResponse;
}

export interface HandlerOptions {
  clientIp?: string;
  provider?: LLMProvider;
  rateLimiter?: ExtractionRateLimiter;
}

export async function handleExtractRequest(
  rawBody: unknown,
  options: HandlerOptions = {}
): Promise<HandlerResult> {
  const startedAt = Date.now();
  const requestId = `req_${generateId().replace(/-/g, '').slice(0, 16)}`;
  const clientIp = options.clientIp ?? 'unknown';
  const limiter = options.rateLimiter ?? defaultRateLimiter;
  const provider = options.provider ?? new EnvLLMProvider();

  // 1. Validate request payload
  const parsedRequest = ExtractRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    const rawText =
      rawBody && typeof rawBody === 'object' && typeof (rawBody as { text?: unknown }).text === 'string'
        ? (rawBody as { text: string }).text.trim()
        : '';

    const isTooLong = rawText.length > MAX_ORDER_TEXT_LENGTH;
    return {
      status: 400,
      body: {
        error: {
          code: isTooLong ? 'INPUT_TOO_LONG' : 'INPUT_EMPTY',
          message:
            parsedRequest.error.issues[0]?.message ??
            'Please provide a valid customer order message.',
          retryable: false,
        },
      },
    };
  }

  // 2. Enforce rate limits (in-memory pre-check + shared cross-instance enforcement)
  const rateCheck = await limiter.check(clientIp);
  if (rateCheck.status === 'limited') {
    return {
      status: 429,
      headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) },
      body: {
        error: {
          code: 'RATE_LIMITED',
          message: rateCheck.message,
          retryable: true,
          retry_after_seconds: rateCheck.retryAfterSeconds,
        },
      },
    };
  }

  if (rateCheck.status === 'unavailable') {
    return {
      status: 503,
      headers: { 'Retry-After': '60' },
      body: {
        error: {
          code: 'RATE_LIMIT_UNAVAILABLE',
          message: rateCheck.message,
          retryable: true,
          retry_after_seconds: 60,
        },
      },
    };
  }

  // 3. Call LLM and validate structured output
  try {
    const rawExtraction = await provider.extractOrderJson({
      text: parsedRequest.data.text,
      timezone: parsedRequest.data.timezone,
    });

    const normalized = normalizeRawExtraction(rawExtraction);
    const validatedOutput = ExtractionDTOSchema.safeParse(normalized);

    if (!validatedOutput.success) {
      console.error(
        JSON.stringify({
          event: 'extract_invalid_output',
          request_id: requestId,
          text_length: parsedRequest.data.text.length,
          latency_ms: Date.now() - startedAt,
        })
      );
      return {
        status: 502,
        body: {
          error: {
            code: 'AI_INVALID_OUTPUT',
            message:
              'The AI returned an unexpected format. Your original text is safe—please try again.',
            retryable: true,
          },
        },
      };
    }

    const latencyMs = Date.now() - startedAt;
    console.info(
      JSON.stringify({
        event: 'extract_success',
        request_id: requestId,
        text_length: parsedRequest.data.text.length,
        latency_ms: latencyMs,
      })
    );

    return {
      status: 200,
      body: {
        request_id: requestId,
        extraction: validatedOutput.data,
        meta: {
          latency_ms: latencyMs,
        },
      },
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;

    if (err instanceof ProviderNotConfiguredError) {
      console.error(
        JSON.stringify({
          event: 'extract_not_configured',
          request_id: requestId,
          latency_ms: latencyMs,
        })
      );
      return {
        status: 500,
        body: {
          error: {
            code: 'PROVIDER_NOT_CONFIGURED',
            message:
              'AI extraction is not configured on the server yet. You can still create the order manually.',
            retryable: false,
          },
        },
      };
    }

    if (err instanceof ProviderTimeoutError) {
      console.warn(
        JSON.stringify({
          event: 'extract_timeout',
          request_id: requestId,
          text_length: parsedRequest.data.text.length,
          latency_ms: latencyMs,
        })
      );
      return {
        status: 504,
        body: {
          error: {
            code: 'AI_TIMEOUT',
            message: 'Extraction took too long and timed out. Your message is preserved—please retry.',
            retryable: true,
          },
        },
      };
    }

    console.error(
      JSON.stringify({
        event: 'extract_failed',
        request_id: requestId,
        text_length: parsedRequest.data.text.length,
        latency_ms: latencyMs,
        error_name: err instanceof Error ? err.name : 'UnknownError',
        error_message: err instanceof Error ? err.message : String(err),
      })
    );

    return {
      status: 502,
      body: {
        error: {
          code: 'EXTRACTION_FAILED',
          message: 'Could not extract the order right now. Your text is preserved—please try again.',
          retryable: true,
        },
      },
    };
  }
}
