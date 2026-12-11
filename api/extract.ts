import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleExtractRequest } from '../src/server/extractHandler.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: {
          code: 'METHOD_NOT_ALLOWED',
          message: 'Method not allowed. Use POST /api/extract.',
          retryable: false,
        },
      })
    );
    return;
  }

  let parsedBody = req.body;
  if (parsedBody === undefined) {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      parsedBody = raw ? JSON.parse(raw) : null;
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: {
            code: 'INVALID_JSON',
            message: 'Request body must be valid JSON.',
            retryable: false,
          },
        })
      );
      return;
    }
  }

  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : undefined) ||
    req.socket?.remoteAddress ||
    'unknown';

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
