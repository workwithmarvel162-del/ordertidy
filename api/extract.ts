import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleExtractRequest } from '../src/server/extractHandler.ts';
import {
  getTrustedClientIp,
  InvalidJsonBodyError,
  PayloadTooLargeError,
  readJsonBodyWithLimit,
} from '../src/server/httpRequest.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
}

function sendJsonError(
  res: ServerResponse,
  status: number,
  code: string,
  message: string
): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      error: {
        code,
        message,
        retryable: false,
      },
    })
  );
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed. Use POST /api/extract.');
    return;
  }

  let parsedBody: unknown;
  try {
    parsedBody = await readJsonBodyWithLimit(req);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendJsonError(
        res,
        413,
        'PAYLOAD_TOO_LARGE',
        'Request body is too large. Please paste a shorter order message.'
      );
      return;
    }
    if (err instanceof InvalidJsonBodyError) {
      sendJsonError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
      return;
    }
    sendJsonError(res, 400, 'INVALID_JSON', 'Could not read request body.');
    return;
  }

  const clientIp = getTrustedClientIp(req);
  const result = await handleExtractRequest(parsedBody, { clientIp });

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  if (result.headers) {
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
  }
  res.end(JSON.stringify(result.body));
}
