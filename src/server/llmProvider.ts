import { EXTRACTION_OUTPUT_JSON_SCHEMA } from '../shared/jsonSchema.ts';
import { buildUserExtractionPrompt, EXTRACTION_SYSTEM_PROMPT } from './prompt.ts';

export class ProviderTimeoutError extends Error {
  constructor(message = 'LLM request timed out') {
    super(message);
    this.name = 'ProviderTimeoutError';
  }
}

export class ProviderNotConfiguredError extends Error {
  constructor(message = 'LLM_API_KEY is not configured on the server') {
    super(message);
    this.name = 'ProviderNotConfiguredError';
  }
}

export class ProviderRequestError extends Error {
  constructor(message = 'LLM provider request failed') {
    super(message);
    this.name = 'ProviderRequestError';
  }
}

export interface LLMProvider {
  extractOrderJson(input: { text: string; timezone?: string }): Promise<unknown>;
}

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['customer', 'items', 'fulfillment', 'special_instructions', 'issues', 'summary'],
  properties: {
    customer: {
      type: 'OBJECT',
      required: ['name', 'contact'],
      properties: {
        name: { type: 'STRING', nullable: true },
        contact: { type: 'STRING', nullable: true },
      },
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['description', 'quantity', 'unit', 'variant', 'notes'],
        properties: {
          description: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          variant: { type: 'STRING', nullable: true },
          notes: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
    fulfillment: {
      type: 'OBJECT',
      required: ['type', 'requested_date_text', 'requested_date', 'requested_time', 'address'],
      properties: {
        type: { type: 'STRING', enum: ['delivery', 'pickup', 'unknown'] },
        requested_date_text: { type: 'STRING', nullable: true },
        requested_date: { type: 'STRING', nullable: true },
        requested_time: { type: 'STRING', nullable: true },
        address: { type: 'STRING', nullable: true },
      },
    },
    special_instructions: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    issues: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['type', 'field', 'description', 'source_excerpt'],
        properties: {
          type: {
            type: 'STRING',
            enum: ['missing_detail', 'conflict', 'ambiguous_date', 'uncertain_quantity', 'other'],
          },
          field: { type: 'STRING' },
          description: { type: 'STRING' },
          source_excerpt: { type: 'STRING', nullable: true },
        },
      },
    },
    summary: { type: 'STRING', nullable: true },
  },
} as const;

function stripMarkdownJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed;
}

function isPlaceholderApiKey(key: string): boolean {
  const trimmed = key.trim();
  return !trimmed || trimmed === 'your_api_key_here' || /^your[_-].*key/i.test(trimmed);
}

export class EnvLLMProvider implements LLMProvider {
  private readonly provider: 'gemini' | 'openai';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options?: {
    provider?: 'gemini' | 'openai';
    apiKey?: string;
    model?: string;
    timeoutMs?: number;
  }) {
    const rawProvider = (options?.provider ?? process.env.LLM_PROVIDER ?? 'gemini').toLowerCase();
    this.provider = rawProvider === 'openai' ? 'openai' : 'gemini';
    this.apiKey = (options?.apiKey ?? process.env.LLM_API_KEY ?? '').trim();
    this.model =
      options?.model ??
      process.env.LLM_MODEL ??
      (this.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite');
    this.timeoutMs = options?.timeoutMs ?? 15000;
  }

  async extractOrderJson(input: { text: string; timezone?: string }): Promise<unknown> {
    if (isPlaceholderApiKey(this.apiKey)) {
      throw new ProviderNotConfiguredError();
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      if (this.provider === 'openai') {
        return await this.callOpenAI(input, controller.signal);
      }
      return await this.callGemini(input, controller.signal);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ProviderTimeoutError();
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private async callGemini(
    input: { text: string; timezone?: string },
    signal: AbortSignal
  ): Promise<unknown> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const response = await fetch(url, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: EXTRACTION_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: buildUserExtractionPrompt(input.text, input.timezone) }],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as { error?: { message?: string; status?: string } };
        if (errJson.error?.message) {
          detail = ` (${errJson.error.status ?? response.status}: ${errJson.error.message})`;
        }
      } catch {
        // ignore body parse failure
      }
      throw new ProviderRequestError(`Gemini API returned HTTP ${response.status}${detail}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new ProviderRequestError('Gemini returned an empty response');
    }

    return JSON.parse(stripMarkdownJsonFences(rawText));
  }

  private async callOpenAI(
    input: { text: string; timezone?: string },
    signal: AbortSignal
  ): Promise<unknown> {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0,
        max_tokens: 1400,
        messages: [
          { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
          { role: 'user', content: buildUserExtractionPrompt(input.text, input.timezone) },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'order_extraction',
            strict: true,
            schema: EXTRACTION_OUTPUT_JSON_SCHEMA,
          },
        },
      }),
    });

    if (!response.ok) {
      throw new ProviderRequestError(`OpenAI API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new ProviderRequestError('OpenAI returned an empty response');
    }

    return JSON.parse(stripMarkdownJsonFences(rawText));
  }
}
