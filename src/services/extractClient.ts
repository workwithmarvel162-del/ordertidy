import type {
  ExtractErrorResponse,
  ExtractionDTO,
  ExtractSuccessResponse,
} from '../shared/schemas.ts';

export class ExtractApiError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, code = 'EXTRACTION_FAILED', retryable = true) {
    super(message);
    this.name = 'ExtractApiError';
    this.code = code;
    this.retryable = retryable;
  }
}

export async function extractOrderFromText(text: string): Promise<ExtractionDTO> {
  const timezone =
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;

  let response: Response;
  try {
    response = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, timezone }),
    });
  } catch {
    throw new ExtractApiError(
      'Network error while reaching the extraction service. Your message is safe—check your connection and retry.',
      'NETWORK_ERROR',
      true
    );
  }

  let payload: ExtractSuccessResponse | ExtractErrorResponse | null = null;
  try {
    payload = (await response.json()) as ExtractSuccessResponse | ExtractErrorResponse;
  } catch {
    throw new ExtractApiError(
      'Unexpected server response. Your message is safe—please try again.',
      'INVALID_RESPONSE',
      true
    );
  }

  if (!response.ok || !payload || 'error' in payload) {
    const errObj = payload && 'error' in payload ? payload.error : null;
    throw new ExtractApiError(
      errObj?.message ?? 'Extraction failed. Please try again.',
      errObj?.code ?? 'EXTRACTION_FAILED',
      errObj?.retryable ?? true
    );
  }

  return payload.extraction;
}
