import type { IncomingMessage } from 'node:http';

export const MAX_REQUEST_BODY_BYTES = 16 * 1024; // 16 KB

export class PayloadTooLargeError extends Error {
  constructor(message = 'Request body exceeds the maximum allowed size.') {
    super(message);
    this.name = 'PayloadTooLargeError';
  }
}

export class InvalidJsonBodyError extends Error {
  constructor(message = 'Request body must be valid JSON.') {
    super(message);
    this.name = 'InvalidJsonBodyError';
  }
}

/**
 * Reads and parses a JSON request body while enforcing a strict byte limit
 * so oversized payloads cannot exhaust server memory before Zod validation.
 */
export async function readJsonBodyWithLimit(
  req: IncomingMessage & { body?: unknown },
  maxBytes: number = MAX_REQUEST_BODY_BYTES
): Promise<unknown> {
  const contentLengthHeader = req.headers['content-length'];
  if (typeof contentLengthHeader === 'string') {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }

  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        throw new PayloadTooLargeError();
      }
      try {
        return req.body ? JSON.parse(req.body) : null;
      } catch {
        throw new InvalidJsonBodyError();
      }
    }
    const serializedBytes = Buffer.byteLength(JSON.stringify(req.body) ?? '', 'utf8');
    if (serializedBytes > maxBytes) {
      throw new PayloadTooLargeError();
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    throw new InvalidJsonBodyError();
  }
}

/**
 * Extracts the client IP, preferring platform-controlled headers (Vercel's
 * x-vercel-forwarded-for / x-real-ip) over client-modifiable x-forwarded-for.
 */
export function getTrustedClientIp(req: IncomingMessage): string {
  const vercelIp = req.headers['x-vercel-forwarded-for'];
  if (typeof vercelIp === 'string' && vercelIp.trim()) {
    return vercelIp.split(',')[0]?.trim() || 'unknown';
  }

  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }

  const forwardedFor = req.headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    const parts = forwardedFor
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
  }

  return req.socket?.remoteAddress || 'unknown';
}
