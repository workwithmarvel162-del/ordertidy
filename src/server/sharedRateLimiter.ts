import { createHash } from 'node:crypto';
import { SlidingWindowRateLimiter } from './rateLimiter.js';
import {
  getRateLimitConfig,
  isSharedRateLimitConfigured,
  type RateLimitConfig,
} from './rateLimitConfig.js';

export type SharedLimitReason = 'ip_minute' | 'ip_day' | 'global_day';

export interface SharedLimitResult {
  allowed: boolean;
  reason?: SharedLimitReason;
  retryAfterSeconds?: number;
}

/** Store-agnostic contract so tests (and future stores) can swap implementations. */
export interface SharedRateLimitStore {
  consume(ip: string, nowMs: number): Promise<SharedLimitResult>;
}

export class RateLimitStoreUnavailableError extends Error {
  constructor(message = 'Shared rate limit store is unavailable') {
    super(message);
    this.name = 'RateLimitStoreUnavailableError';
  }
}

export type RateLimitOutcome =
  | { status: 'allowed' }
  | { status: 'limited'; reason: SharedLimitReason; retryAfterSeconds: number; message: string }
  | { status: 'unavailable'; message: string };

export const RATE_LIMIT_MESSAGES = {
  ip_minute: 'Too many extraction requests from this device. Please wait a minute and try again.',
  ip_day: "You have reached today's extraction limit for this device. Please try again tomorrow.",
  global_day: 'OrderTidy has reached its daily extraction capacity. Please try again tomorrow.',
  unavailable: 'Order extraction is temporarily unavailable. Please try again in a minute.',
} as const;

const MINUTE_KEY_TTL_SECONDS = 120;
const DAY_KEY_TTL_SECONDS = 2 * 24 * 60 * 60;
const DEFAULT_REQUEST_TIMEOUT_MS = 2500;

/**
 * Atomic check-and-increment. Redis runs the whole script as one operation,
 * so concurrent requests cannot both read "below limit" and over-consume.
 * Rejected requests are not counted against any limit.
 */
const CONSUME_SCRIPT = `
local minuteCount = tonumber(redis.call('GET', KEYS[1]) or '0')
if minuteCount >= tonumber(ARGV[1]) then
  return {0, 'ip_minute', redis.call('TTL', KEYS[1])}
end
local ipDayCount = tonumber(redis.call('GET', KEYS[2]) or '0')
if ipDayCount >= tonumber(ARGV[2]) then
  return {0, 'ip_day', redis.call('TTL', KEYS[2])}
end
local globalDayCount = tonumber(redis.call('GET', KEYS[3]) or '0')
if globalDayCount >= tonumber(ARGV[3]) then
  return {0, 'global_day', redis.call('TTL', KEYS[3])}
end
minuteCount = redis.call('INCR', KEYS[1])
if minuteCount == 1 then redis.call('EXPIRE', KEYS[1], ARGV[4]) end
ipDayCount = redis.call('INCR', KEYS[2])
if ipDayCount == 1 then redis.call('EXPIRE', KEYS[2], ARGV[5]) end
globalDayCount = redis.call('INCR', KEYS[3])
if globalDayCount == 1 then redis.call('EXPIRE', KEYS[3], ARGV[6]) end
return {1, '', 0}
`.trim();

function hashIp(ip: string): string {
  // Raw IPs are personal data; only an opaque hash is stored in Redis.
  return createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

function dayWindow(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export interface UpstashRateLimitStoreOptions {
  url: string;
  token: string;
  perMinutePerIp: number;
  perDayPerIp: number;
  globalDailyCap: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Upstash Redis REST implementation. Credentials travel in the
 * Authorization header (never the URL) and stay server-side.
 */
export class UpstashRateLimitStore implements SharedRateLimitStore {
  private readonly url: string;
  private readonly token: string;
  private readonly perMinutePerIp: number;
  private readonly perDayPerIp: number;
  private readonly globalDailyCap: number;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: UpstashRateLimitStoreOptions) {
    this.url = options.url;
    this.token = options.token;
    this.perMinutePerIp = options.perMinutePerIp;
    this.perDayPerIp = options.perDayPerIp;
    this.globalDailyCap = options.globalDailyCap;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }

  async consume(ip: string, nowMs: number): Promise<SharedLimitResult> {
    const ipHash = hashIp(ip);
    const minuteKey = `ordertidy:rl:ip:${ipHash}:minute:${Math.floor(nowMs / 60_000)}`;
    const dayKey = `ordertidy:rl:ip:${ipHash}:day:${dayWindow(nowMs)}`;
    const globalKey = `ordertidy:rl:global:day:${dayWindow(nowMs)}`;

    const command = [
      'EVAL',
      CONSUME_SCRIPT,
      '3',
      minuteKey,
      dayKey,
      globalKey,
      String(this.perMinutePerIp),
      String(this.perDayPerIp),
      String(this.globalDailyCap),
      String(MINUTE_KEY_TTL_SECONDS),
      String(DAY_KEY_TTL_SECONDS),
      String(DAY_KEY_TTL_SECONDS),
    ];

    let response: Response;
    try {
      response = await this.fetchImpl(this.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new RateLimitStoreUnavailableError('Rate limit store request failed');
    }

    if (!response.ok) {
      throw new RateLimitStoreUnavailableError(`Rate limit store returned HTTP ${response.status}`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new RateLimitStoreUnavailableError('Rate limit store returned invalid JSON');
    }

    if (!payload || typeof payload !== 'object' || 'error' in payload) {
      throw new RateLimitStoreUnavailableError('Rate limit store returned an error');
    }

    const result = (payload as { result?: unknown }).result;
    if (!Array.isArray(result) || result.length < 2) {
      throw new RateLimitStoreUnavailableError('Rate limit store returned an unexpected result');
    }

    if (Number(result[0]) === 1) {
      return { allowed: true };
    }

    const rawReason = String(result[1]);
    const reason: SharedLimitReason =
      rawReason === 'ip_day' || rawReason === 'global_day' ? rawReason : 'ip_minute';
    const ttl = Number(result[2]);
    return {
      allowed: false,
      reason,
      retryAfterSeconds: Number.isFinite(ttl) && ttl > 0 ? Math.ceil(ttl) : 60,
    };
  }
}

export interface ExtractionRateLimiterOptions {
  config: RateLimitConfig;
  localLimiter: SlidingWindowRateLimiter;
  sharedStore?: SharedRateLimitStore | null;
}

/**
 * Combines the in-memory limiter (fast, per-instance pre-check) with the
 * shared store (authoritative, cross-instance enforcement).
 */
export class ExtractionRateLimiter {
  private readonly config: RateLimitConfig;
  private readonly localLimiter: SlidingWindowRateLimiter;
  private readonly sharedStore: SharedRateLimitStore | null;

  constructor(options: ExtractionRateLimiterOptions) {
    this.config = options.config;
    this.localLimiter = options.localLimiter;
    this.sharedStore = options.sharedStore ?? null;
  }

  async check(ip: string, nowMs: number = Date.now()): Promise<RateLimitOutcome> {
    // 1. In-memory pre-check: cheap, but not authoritative across instances.
    const local = this.localLimiter.check(ip, nowMs);
    if (!local.allowed) {
      return {
        status: 'limited',
        reason: 'ip_minute',
        retryAfterSeconds: local.retryAfterSeconds ?? 60,
        message: RATE_LIMIT_MESSAGES.ip_minute,
      };
    }

    // 2. Shared store is authoritative. Without it, production fails closed.
    if (!this.sharedStore) {
      if (this.config.isProduction) {
        console.error(JSON.stringify({ event: 'rate_limit_store_not_configured' }));
        return { status: 'unavailable', message: RATE_LIMIT_MESSAGES.unavailable };
      }
      return { status: 'allowed' };
    }

    try {
      const shared = await this.sharedStore.consume(ip, nowMs);
      if (shared.allowed) return { status: 'allowed' };

      const reason = shared.reason ?? 'ip_minute';
      return {
        status: 'limited',
        reason,
        retryAfterSeconds: shared.retryAfterSeconds ?? 60,
        message: RATE_LIMIT_MESSAGES[reason],
      };
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'rate_limit_store_unavailable',
          error_name: err instanceof Error ? err.name : 'UnknownError',
        })
      );
      return { status: 'unavailable', message: RATE_LIMIT_MESSAGES.unavailable };
    }
  }
}

export function createDefaultExtractionRateLimiter(
  env: NodeJS.ProcessEnv = process.env
): ExtractionRateLimiter {
  const config = getRateLimitConfig(env);
  const sharedStore = isSharedRateLimitConfigured(config)
    ? new UpstashRateLimitStore({
        url: config.upstashUrl as string,
        token: config.upstashToken as string,
        perMinutePerIp: config.perMinutePerIp,
        perDayPerIp: config.perDayPerIp,
        globalDailyCap: config.globalDailyCap,
      })
    : null;

  return new ExtractionRateLimiter({
    config,
    localLimiter: new SlidingWindowRateLimiter(config.perMinutePerIp, config.perDayPerIp),
    sharedStore,
  });
}
