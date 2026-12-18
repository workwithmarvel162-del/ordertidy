import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  getTrustedClientIp,
  InvalidJsonBodyError,
  MAX_REQUEST_BODY_BYTES,
  PayloadTooLargeError,
  readJsonBodyWithLimit,
} from '../server/httpRequest.ts';

function createMockRequest(
  chunks: string[],
  headers: Record<string, string> = {},
  remoteAddress = '127.0.0.1'
): IncomingMessage {
  const stream = Readable.from(chunks.map((c) => Buffer.from(c, 'utf8')));
  return Object.assign(stream, {
    headers,
    socket: { remoteAddress },
  }) as unknown as IncomingMessage;
}

describe('httpRequest helpers', () => {
  it('parses valid JSON within the 16 KB limit', async () => {
    const req = createMockRequest([JSON.stringify({ text: '20 meatpies' })]);
    const body = await readJsonBodyWithLimit(req);
    expect(body).toEqual({ text: '20 meatpies' });
  });

  it('rejects streamed bodies exceeding MAX_REQUEST_BODY_BYTES with PayloadTooLargeError', async () => {
    const oversized = JSON.stringify({ text: 'a'.repeat(MAX_REQUEST_BODY_BYTES + 256) });
    const req = createMockRequest([oversized]);
    await expect(readJsonBodyWithLimit(req)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it('rejects requests whose content-length exceeds MAX_REQUEST_BODY_BYTES', async () => {
    const req = createMockRequest(['{}'], {
      'content-length': String(MAX_REQUEST_BODY_BYTES + 1),
    });
    await expect(readJsonBodyWithLimit(req)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it('rejects malformed JSON with InvalidJsonBodyError', async () => {
    const req = createMockRequest(['{bad json']);
    await expect(readJsonBodyWithLimit(req)).rejects.toBeInstanceOf(InvalidJsonBodyError);
  });

  it('prefers platform-controlled headers over spoofable leftmost x-forwarded-for', () => {
    const vercelReq = createMockRequest([], {
      'x-vercel-forwarded-for': '203.0.113.5',
      'x-forwarded-for': '198.51.100.1, 203.0.113.5',
    });
    expect(getTrustedClientIp(vercelReq)).toBe('203.0.113.5');

    const realIpReq = createMockRequest([], {
      'x-real-ip': '203.0.113.9',
      'x-forwarded-for': '198.51.100.1',
    });
    expect(getTrustedClientIp(realIpReq)).toBe('203.0.113.9');

    const xffReq = createMockRequest([], {
      'x-forwarded-for': '198.51.100.1, 203.0.113.42',
    });
    expect(getTrustedClientIp(xffReq)).toBe('203.0.113.42');
  });
});
