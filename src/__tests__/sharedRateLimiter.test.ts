import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_RATE_LIMITS,
  getRateLimitConfig,
  isSharedRateLimitConfigured,
} from '../server/rateLimitConfig.ts';
import { SlidingWindowRateLimiter } from '../server/rateLimiter.ts';
import {
  ExtractionRateLimiter,
  RATE_LIMIT_MESSAGES,
  RateLimitStoreUnavailableError,
  UpstashRateLimitStore,
  type SharedLimitResult,
  type SharedRateLimitStore,
} from '../server/sharedRateLimiter.ts';

const T0 = new Date('2026-12-18T10:00:00.000Z').getTime();
const ONE_MINUTE = 60_000;

interface FakeLimits {
  perMinutePerIp: number;
  perDayPerIp: number;
  globalDailyCap: number;
}

const BASE_LIMITS: FakeLimits = { perMinutePerIp: 3, perDayPerIp: 5, globalDailyCap: 8 };

/**
 * In-process stand-in for Redis. `consume` has no await points, so it behaves
 * atomically like the real Lua script.
 */
class FakeSharedStore implements SharedRateLimitStore {
  readonly minuteCounts = new Map<string, number>();
  readonly ipDayCounts = new Map<string, number>();
  readonly globalDayCounts = new Map<string, number>();
  calls = 0;

  constructor(private readonly limits: FakeLimits) {}

  async consume(ip: string, nowMs: number): Promise<SharedLimitResult> {
    this.calls += 1;
    const minuteKey = `${ip}:${Math.floor(nowMs / ONE_MINUTE)}`;
    const dayKey = new Date(nowMs).toISOString().slice(0, 10);
    const ipDayKey = `${ip}:${dayKey}`;

    const minute = this.minuteCounts.get(minuteKey) ?? 0;
    if (minute >= this.limits.perMinutePerIp) {
      return { allowed: false, reason: 'ip_minute', retryAfterSeconds: 30 };
    }
    const ipDay = this.ipDayCounts.get(ipDayKey) ?? 0;
    if (ipDay >= this.limits.perDayPerIp) {
      return { allowed: false, reason: 'ip_day', retryAfterSeconds: 3600 };
    }
    const globalDay = this.globalDayCounts.get(dayKey) ?? 0;
    if (globalDay >= this.limits.globalDailyCap) {
      return { allowed: false, reason: 'global_day', retryAfterSeconds: 3600 };
    }

    this.minuteCounts.set(minuteKey, minute + 1);
    this.ipDayCounts.set(ipDayKey, ipDay + 1);
    this.globalDayCounts.set(dayKey, globalDay + 1);
    return { allowed: true };
  }
}

function createLimiter(
  store: SharedRateLimitStore | null,
  limits: FakeLimits = BASE_LIMITS,
  env: NodeJS.ProcessEnv = { NODE_ENV: 'test' }
): ExtractionRateLimiter {
  return new ExtractionRateLimiter({
    config: getRateLimitConfig({
      ...env,
      RATE_LIMIT_PER_MINUTE: String(limits.perMinutePerIp),
      RATE_LIMIT_PER_DAY_PER_IP: String(limits.perDayPerIp),
      RATE_LIMIT_GLOBAL_DAILY_CAP: String(limits.globalDailyCap),
    }),
    // High local limits so shared-store behavior is isolated in these tests.
    localLimiter: new SlidingWindowRateLimiter(1000, 1000),
    sharedStore: store,
  });
}

function createUpstashStore(
  fetchImpl: typeof fetch,
  overrides: Partial<{ timeoutMs: number }> = {}
): UpstashRateLimitStore {
  return new UpstashRateLimitStore({
    url: 'https://example.upstash.io',
    token: 'secret-token',
    perMinutePerIp: 10,
    perDayPerIp: 60,
    globalDailyCap: 300,
    fetchImpl,
    ...overrides,
  });
}

describe('rate limit configuration', () => {
  it('uses documented defaults when nothing is configured', () => {
    const config = getRateLimitConfig({} as NodeJS.ProcessEnv);
    expect(config.perMinutePerIp).toBe(DEFAULT_RATE_LIMITS.perMinutePerIp);
    expect(config.perDayPerIp).toBe(DEFAULT_RATE_LIMITS.perDayPerIp);
    expect(config.globalDailyCap).toBe(DEFAULT_RATE_LIMITS.globalDailyCap);
    expect(config.upstashUrl).toBeNull();
    expect(config.upstashToken).toBeNull();
    expect(config.isProduction).toBe(false);
    expect(isSharedRateLimitConfigured(config)).toBe(false);
  });

  it('reads env overrides and falls back on invalid values', () => {
    const config = getRateLimitConfig({
      RATE_LIMIT_PER_MINUTE: '5',
      RATE_LIMIT_PER_DAY_PER_IP: 'not-a-number',
      RATE_LIMIT_GLOBAL_DAILY_CAP: '50',
      UPSTASH_REDIS_REST_URL: 'https://x.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'tok',
      NODE_ENV: 'production',
    } as NodeJS.ProcessEnv);

    expect(config.perMinutePerIp).toBe(5);
    expect(config.perDayPerIp).toBe(DEFAULT_RATE_LIMITS.perDayPerIp);
    expect(config.globalDailyCap).toBe(50);
    expect(isSharedRateLimitConfigured(config)).toBe(true);
    expect(config.isProduction).toBe(true);
  });
});

describe('ExtractionRateLimiter', () => {
  it('enforces the shared per-IP minute limit and resets on the next window', async () => {
    const limiter = createLimiter(new FakeSharedStore(BASE_LIMITS));

    for (let i = 0; i < BASE_LIMITS.perMinutePerIp; i += 1) {
      expect((await limiter.check('1.1.1.1', T0)).status).toBe('allowed');
    }

    const blocked = await limiter.check('1.1.1.1', T0);
    expect(blocked.status).toBe('limited');
    if (blocked.status === 'limited') {
      expect(blocked.reason).toBe('ip_minute');
      expect(blocked.message).toBe(RATE_LIMIT_MESSAGES.ip_minute);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    }

    expect((await limiter.check('1.1.1.1', T0 + ONE_MINUTE)).status).toBe('allowed');
  });

  it('tracks different IPs in separate buckets', async () => {
    const limiter = createLimiter(new FakeSharedStore(BASE_LIMITS));

    for (let i = 0; i < BASE_LIMITS.perMinutePerIp; i += 1) {
      await limiter.check('1.1.1.1', T0);
    }
    expect((await limiter.check('1.1.1.1', T0)).status).toBe('limited');
    expect((await limiter.check('2.2.2.2', T0)).status).toBe('allowed');
  });

  it('enforces the shared per-IP daily limit across minute windows', async () => {
    const limiter = createLimiter(
      new FakeSharedStore({ perMinutePerIp: 100, perDayPerIp: 2, globalDailyCap: 10 })
    );

    expect((await limiter.check('1.1.1.1', T0)).status).toBe('allowed');
    expect((await limiter.check('1.1.1.1', T0 + ONE_MINUTE)).status).toBe('allowed');

    const blocked = await limiter.check('1.1.1.1', T0 + 2 * ONE_MINUTE);
    expect(blocked.status).toBe('limited');
    if (blocked.status === 'limited') {
      expect(blocked.reason).toBe('ip_day');
      expect(blocked.message).toBe(RATE_LIMIT_MESSAGES.ip_day);
    }

    // Next UTC day resets the daily bucket.
    const nextDay = new Date('2026-12-19T10:00:00.000Z').getTime();
    expect((await limiter.check('1.1.1.1', nextDay)).status).toBe('allowed');
  });

  it('enforces the global daily cap across different IPs', async () => {
    const limiter = createLimiter(
      new FakeSharedStore({ perMinutePerIp: 100, perDayPerIp: 100, globalDailyCap: 2 })
    );

    expect((await limiter.check('1.1.1.1', T0)).status).toBe('allowed');
    expect((await limiter.check('2.2.2.2', T0)).status).toBe('allowed');

    const blocked = await limiter.check('3.3.3.3', T0);
    expect(blocked.status).toBe('limited');
    if (blocked.status === 'limited') {
      expect(blocked.reason).toBe('global_day');
      expect(blocked.message).toBe(RATE_LIMIT_MESSAGES.global_day);
    }

    const nextDay = new Date('2026-12-19T00:00:01.000Z').getTime();
    expect((await limiter.check('3.3.3.3', nextDay)).status).toBe('allowed');
  });

  it('never allows more than the cap under concurrent requests', async () => {
    const limiter = createLimiter(
      new FakeSharedStore({ perMinutePerIp: 100, perDayPerIp: 100, globalDailyCap: 5 })
    );

    const outcomes = await Promise.all(
      Array.from({ length: 20 }, (_, i) => limiter.check(`10.0.0.${i}`, T0))
    );

    expect(outcomes.filter((o) => o.status === 'allowed')).toHaveLength(5);
    expect(outcomes.filter((o) => o.status === 'limited')).toHaveLength(15);
  });

  it('fails closed when the shared store throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failingStore: SharedRateLimitStore = {
      async consume() {
        throw new RateLimitStoreUnavailableError();
      },
    };

    const outcome = await createLimiter(failingStore).check('1.2.3.4', T0);
    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.message).toBe(RATE_LIMIT_MESSAGES.unavailable);
    }
    errorSpy.mockRestore();
  });

  it('fails closed in production when no shared store is configured', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const productionLimiter = createLimiter(null, BASE_LIMITS, { NODE_ENV: 'production' });

    expect((await productionLimiter.check('1.2.3.4', T0)).status).toBe('unavailable');

    // Local development keeps working with the in-memory limiter only.
    expect((await createLimiter(null).check('1.2.3.4', T0)).status).toBe('allowed');
    errorSpy.mockRestore();
  });

  it('short-circuits on the in-memory limiter before consulting the shared store', async () => {
    const store = new FakeSharedStore(BASE_LIMITS);
    const limiter = new ExtractionRateLimiter({
      config: getRateLimitConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      localLimiter: new SlidingWindowRateLimiter(1, 10),
      sharedStore: store,
    });

    expect((await limiter.check('9.9.9.9', T0)).status).toBe('allowed');
    expect((await limiter.check('9.9.9.9', T0)).status).toBe('limited');
    expect(store.calls).toBe(1);
  });
});

describe('UpstashRateLimitStore', () => {
  it('sends one atomic EVAL command with hashed IP keys and configured limits', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: [1, '', 0] }),
    });
    const store = createUpstashStore(fetchMock as unknown as typeof fetch);

    const result = await store.consume('1.2.3.4', T0);

    expect(result.allowed).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://example.upstash.io');
    expect(String(url)).not.toContain('secret-token');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');

    const command = JSON.parse(String(init.body)) as string[];
    expect(command[0]).toBe('EVAL');
    expect(command[2]).toBe('3');
    expect(command[3]).toMatch(/^ordertidy:rl:ip:[a-f0-9]{24}:minute:\d+$/);
    expect(command[4]).toMatch(/^ordertidy:rl:ip:[a-f0-9]{24}:day:\d{4}-\d{2}-\d{2}$/);
    expect(command[5]).toMatch(/^ordertidy:rl:global:day:\d{4}-\d{2}-\d{2}$/);
    expect(command.slice(6, 9)).toEqual(['10', '60', '300']);
    expect(JSON.stringify(command)).not.toContain('1.2.3.4');
  });

  it('parses a denial with reason and TTL', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: [0, 'global_day', 42] }),
    });
    const store = createUpstashStore(fetchMock as unknown as typeof fetch);

    await expect(store.consume('1.2.3.4', T0)).resolves.toEqual({
      allowed: false,
      reason: 'global_day',
      retryAfterSeconds: 42,
    });
  });

  it('throws RateLimitStoreUnavailableError on HTTP errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    const store = createUpstashStore(fetchMock as unknown as typeof fetch);

    await expect(store.consume('1.2.3.4', T0)).rejects.toBeInstanceOf(
      RateLimitStoreUnavailableError
    );
  });

  it('throws RateLimitStoreUnavailableError on network failures', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const store = createUpstashStore(fetchMock as unknown as typeof fetch);

    await expect(store.consume('1.2.3.4', T0)).rejects.toBeInstanceOf(
      RateLimitStoreUnavailableError
    );
  });

  it('throws RateLimitStoreUnavailableError on Redis error payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ error: 'ERR Error running script' }),
    });
    const store = createUpstashStore(fetchMock as unknown as typeof fetch);

    await expect(store.consume('1.2.3.4', T0)).rejects.toBeInstanceOf(
      RateLimitStoreUnavailableError
    );
  });
});
