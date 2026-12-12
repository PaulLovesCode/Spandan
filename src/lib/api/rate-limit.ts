export type RateLimitResult = {
  allowed: boolean
  limit: number
  remaining: number
  resetAt: number
  retryAfterSeconds: number
}

type Bucket = {
  timestamps: number[]
}

const DEFAULT_LIMIT = 120
const DEFAULT_WINDOW_MS = 60_000

const buckets = new Map<string, Bucket>()

/**
 * In-memory sliding-window rate limiter keyed by API key id (or org id).
 * shortcut: single-process store; move to Redis/Postgres if horizontal web scaling is added.
 */
export function checkRateLimit(
  key: string,
  options: { limit?: number; windowMs?: number; now?: number } = {},
): RateLimitResult {
  const limit = options.limit ?? DEFAULT_LIMIT
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS
  const now = options.now ?? Date.now()
  const cutoff = now - windowMs

  const bucket = buckets.get(key) ?? { timestamps: [] }
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff)

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now
    const resetAt = oldest + windowMs
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000))
    buckets.set(key, bucket)
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    }
  }

  bucket.timestamps.push(now)
  buckets.set(key, bucket)
  const oldest = bucket.timestamps[0] ?? now
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    resetAt: oldest + windowMs,
    retryAfterSeconds: 0,
  }
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'x-ratelimit-limit': String(result.limit),
    'x-ratelimit-remaining': String(result.remaining),
    'x-ratelimit-reset': String(Math.ceil(result.resetAt / 1000)),
  }
  if (!result.allowed) {
    headers['retry-after'] = String(result.retryAfterSeconds)
  }
  return headers
}

export function resetRateLimits(): void {
  buckets.clear()
}
