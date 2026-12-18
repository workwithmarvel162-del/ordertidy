/**
 * Single source of truth for rate-limit configuration.
 * Every limit is overridable through environment variables and every
 * default lives here instead of being scattered across the server code.
 */
export interface RateLimitConfig {
  perMinutePerIp: number;
  perDayPerIp: number;
  globalDailyCap: number;
  upstashUrl: string | null;
  upstashToken: string | null;
  isProduction: boolean;
}

export const DEFAULT_RATE_LIMITS = {
  perMinutePerIp: 10,
  perDayPerIp: 60,
  globalDailyCap: 300,
} as const;

function readPositiveInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getRateLimitConfig(env: NodeJS.ProcessEnv = process.env): RateLimitConfig {
  return {
    perMinutePerIp: readPositiveInt(
      env,
      'RATE_LIMIT_PER_MINUTE',
      DEFAULT_RATE_LIMITS.perMinutePerIp
    ),
    perDayPerIp: readPositiveInt(
      env,
      'RATE_LIMIT_PER_DAY_PER_IP',
      DEFAULT_RATE_LIMITS.perDayPerIp
    ),
    globalDailyCap: readPositiveInt(
      env,
      'RATE_LIMIT_GLOBAL_DAILY_CAP',
      DEFAULT_RATE_LIMITS.globalDailyCap
    ),
    upstashUrl: env.UPSTASH_REDIS_REST_URL?.trim() || null,
    upstashToken: env.UPSTASH_REDIS_REST_TOKEN?.trim() || null,
    isProduction: env.NODE_ENV === 'production',
  };
}

export function isSharedRateLimitConfigured(config: RateLimitConfig): boolean {
  return Boolean(config.upstashUrl && config.upstashToken);
}
