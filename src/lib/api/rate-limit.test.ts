import { beforeEach, describe, expect, it } from 'vitest'
import { checkRateLimit, rateLimitHeaders, resetRateLimits } from './rate-limit'

describe('checkRateLimit', () => {
  beforeEach(() => {
    resetRateLimits()
  })

  it('allows requests up to the limit and blocks the next one', () => {
    const now = 1_700_000_000_000
    const r1 = checkRateLimit('key-1', { limit: 2, windowMs: 60_000, now })
    const r2 = checkRateLimit('key-1', { limit: 2, windowMs: 60_000, now: now + 100 })
    const r3 = checkRateLimit('key-1', { limit: 2, windowMs: 60_000, now: now + 200 })

    expect(r1.allowed).toBe(true)
    expect(r1.remaining).toBe(1)
    expect(r2.allowed).toBe(true)
    expect(r2.remaining).toBe(0)
    expect(r3.allowed).toBe(false)
    expect(r3.remaining).toBe(0)
    expect(r3.retryAfterSeconds).toBe(60)
  })

  it('resets after the sliding window expires', () => {
    const now = 1_700_000_000_000
    checkRateLimit('key-2', { limit: 1, windowMs: 10_000, now })
    const blocked = checkRateLimit('key-2', { limit: 1, windowMs: 10_000, now: now + 5_000 })
    const allowed = checkRateLimit('key-2', { limit: 1, windowMs: 10_000, now: now + 10_001 })

    expect(blocked.allowed).toBe(false)
    expect(allowed.allowed).toBe(true)
  })

  it('isolates buckets per key', () => {
    const now = 1_700_000_000_000
    checkRateLimit('key-a', { limit: 1, windowMs: 60_000, now })
    const other = checkRateLimit('key-b', { limit: 1, windowMs: 60_000, now })
    expect(other.allowed).toBe(true)
  })

  it('formats standard rate limit headers including retry-after when blocked', () => {
    const now = 1_700_000_000_000
    checkRateLimit('key-h', { limit: 1, windowMs: 30_000, now })
    const blocked = checkRateLimit('key-h', { limit: 1, windowMs: 30_000, now: now + 1_000 })
    const headers = rateLimitHeaders(blocked)

    expect(headers['x-ratelimit-limit']).toBe('1')
    expect(headers['x-ratelimit-remaining']).toBe('0')
    expect(headers['retry-after']).toBe('29')
  })
})
