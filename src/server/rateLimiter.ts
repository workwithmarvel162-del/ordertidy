export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds?: number;
}

interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly perMinuteLimit: number;
  private readonly perDayLimit: number;
  private readonly buckets = new Map<string, BucketEntry>();

  constructor(perMinuteLimit = 10, perDayLimit = 60) {
    this.perMinuteLimit = perMinuteLimit;
    this.perDayLimit = perDayLimit;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitResult {
    const oneDayMs = 24 * 60 * 60 * 1000;
    const oneMinuteMs = 60 * 1000;

    const entry = this.buckets.get(key) ?? { timestamps: [] };
    // Prune entries older than 24h
    entry.timestamps = entry.timestamps.filter((ts) => nowMs - ts < oneDayMs);

    const lastMinuteCount = entry.timestamps.filter((ts) => nowMs - ts < oneMinuteMs).length;
    if (lastMinuteCount >= this.perMinuteLimit) {
      const oldestInMinute = entry.timestamps.find((ts) => nowMs - ts < oneMinuteMs) ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestInMinute + oneMinuteMs - nowMs) / 1000));
      this.buckets.set(key, entry);
      return { allowed: false, retryAfterSeconds };
    }

    if (entry.timestamps.length >= this.perDayLimit) {
      const oldestInDay = entry.timestamps[0] ?? nowMs;
      const retryAfterSeconds = Math.max(60, Math.ceil((oldestInDay + oneDayMs - nowMs) / 1000));
      this.buckets.set(key, entry);
      return { allowed: false, retryAfterSeconds };
    }

    entry.timestamps.push(nowMs);
    this.buckets.set(key, entry);

    // Periodic cleanup if map grows large
    if (this.buckets.size > 2000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.timestamps.every((ts) => nowMs - ts >= oneDayMs)) {
          this.buckets.delete(k);
        }
      }
    }

    return { allowed: true };
  }
}
