import { describe, expect, it, vi } from 'vitest';
import { handleExtractRequest } from '../server/extractHandler.ts';
import { EnvLLMProvider, ProviderTimeoutError, type LLMProvider } from '../server/llmProvider.ts';
import { SlidingWindowRateLimiter } from '../server/rateLimiter.ts';

describe('handleExtractRequest', () => {
  it('rejects empty input with 400', async () => {
    const res = await handleExtractRequest({ text: '   ' });
    expect(res.status).toBe(400);
    if ('error' in res.body) {
      expect(res.body.error.code).toBe('INPUT_EMPTY');
      expect(res.body.error.retryable).toBe(false);
    }
  });

  it('returns 200 with validated extraction on valid LLM output', async () => {
    const mockProvider: LLMProvider = {
      async extractOrderJson() {
        return {
          customer: { name: 'Ama', contact: null },
          items: [
            {
              description: 'Cupcakes',
              quantity: 30,
              unit: 'pieces',
              variant: 'Chocolate',
              notes: [],
            },
          ],
          fulfillment: {
            type: 'delivery',
            requested_date_text: 'Friday',
            requested_date: null,
            requested_time: '2pm',
            address: 'East Legon',
          },
          special_instructions: ['Happy Birthday'],
          issues: [],
          summary: '30 chocolate cupcakes for delivery to East Legon.',
        };
      },
    };

    const res = await handleExtractRequest(
      { text: '30 chocolate cupcakes to East Legon Friday 2pm' },
      { provider: mockProvider, rateLimiter: new SlidingWindowRateLimiter(10, 60) }
    );

    expect(res.status).toBe(200);
    if ('extraction' in res.body) {
      expect(res.body.extraction.items[0]?.quantity).toBe(30);
    }
  });

  it('returns 502 when LLM produces malformed schema output', async () => {
    const badProvider: LLMProvider = {
      async extractOrderJson() {
        return { unexpected: true };
      },
    };

    const res = await handleExtractRequest(
      { text: '10 meatpies for tomorrow' },
      { provider: badProvider, rateLimiter: new SlidingWindowRateLimiter(10, 60) }
    );
    expect(res.status).toBe(502);
    if ('error' in res.body) {
      expect(res.body.error.code).toBe('AI_INVALID_OUTPUT');
      expect(res.body.error.retryable).toBe(true);
    }
  });

  it('returns 504 on upstream provider timeout', async () => {
    const timeoutProvider: LLMProvider = {
      async extractOrderJson() {
        throw new ProviderTimeoutError();
      },
    };

    const res = await handleExtractRequest(
      { text: '10 meatpies for tomorrow' },
      { provider: timeoutProvider, rateLimiter: new SlidingWindowRateLimiter(10, 60) }
    );
    expect(res.status).toBe(504);
    if ('error' in res.body) {
      expect(res.body.error.code).toBe('AI_TIMEOUT');
      expect(res.body.error.retryable).toBe(true);
    }
  });

  it('enforces per-IP rate limiting with 429', async () => {
    const okProvider: LLMProvider = {
      async extractOrderJson() {
        return {
          customer: { name: null, contact: null },
          items: [],
          fulfillment: {
            type: 'unknown',
            requested_date_text: null,
            requested_date: null,
            requested_time: null,
            address: null,
          },
          special_instructions: [],
          issues: [],
          summary: null,
        };
      },
    };
    const limiter = new SlidingWindowRateLimiter(1, 5);

    const first = await handleExtractRequest(
      { text: '10 meatpies' },
      { clientIp: '1.2.3.4', provider: okProvider, rateLimiter: limiter }
    );
    expect(first.status).toBe(200);

    const second = await handleExtractRequest(
      { text: '10 meatpies' },
      { clientIp: '1.2.3.4', provider: okProvider, rateLimiter: limiter }
    );
    expect(second.status).toBe(429);
  });

  it('returns 500 PROVIDER_NOT_CONFIGURED when LLM_API_KEY is still the placeholder value', async () => {
    const placeholderProvider = new EnvLLMProvider({
      provider: 'gemini',
      apiKey: 'your_api_key_here',
    });

    const res = await handleExtractRequest(
      { text: '10 meatpies for Friday' },
      { provider: placeholderProvider, rateLimiter: new SlidingWindowRateLimiter(10, 60) }
    );

    expect(res.status).toBe(500);
    if ('error' in res.body) {
      expect(res.body.error.code).toBe('PROVIDER_NOT_CONFIGURED');
    }
  });

  it('sends the Gemini API key via x-goog-api-key header rather than the URL', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    customer: { name: 'Ama', contact: null },
                    items: [],
                    fulfillment: {
                      type: 'pickup',
                      requested_date_text: null,
                      requested_date: null,
                      requested_time: null,
                      address: null,
                    },
                    special_instructions: [],
                    issues: [],
                    summary: null,
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    vi.stubGlobal('fetch', mockFetch);
    try {
      const provider = new EnvLLMProvider({
        provider: 'gemini',
        apiKey: 'test-secret-key-1234',
        model: 'gemini-3.5-flash-lite',
      });
      await provider.extractOrderJson({ text: '10 meatpies' });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(calledUrl).not.toContain('key=');
      expect(calledUrl).not.toContain('test-secret-key-1234');
      expect((calledInit.headers as Record<string, string>)['x-goog-api-key']).toBe(
        'test-secret-key-1234'
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
