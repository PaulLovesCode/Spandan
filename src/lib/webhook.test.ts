import { describe, expect, it, vi } from 'vitest'
import { isPrivateHost, signWebhook, verifyWebhookSignature, webhookUrl } from './webhook'

const secret = 'a'.repeat(64)
const body = JSON.stringify({ event: 'study.quality_checked', study: { id: 'abc' } })
const timestamp = '1765000000'
const now = Number(timestamp) * 1000 + 30_000

describe('webhook signatures', () => {
  it('accepts an untampered delivery', () => {
    const signature = signWebhook(secret, timestamp, body)
    expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/)
    expect(verifyWebhookSignature({ secret, timestamp, body, signature, now })).toBe(true)
  })

  it('rejects a changed body, a changed signature, a wrong secret, and a stale timestamp', () => {
    const signature = signWebhook(secret, timestamp, body)
    const base = { secret, timestamp, body, signature, now }

    expect(verifyWebhookSignature({ ...base, body: body.replace('abc', 'abd') })).toBe(false)
    expect(verifyWebhookSignature({ ...base, signature: signature.slice(0, -1) + '0' })).toBe(false)
    expect(verifyWebhookSignature({ ...base, secret: 'b'.repeat(64) })).toBe(false)
    expect(verifyWebhookSignature({ ...base, now: now + 301_000 })).toBe(false)
    expect(verifyWebhookSignature({ ...base, timestamp: 'not-a-number' })).toBe(false)
  })
})

describe('webhook endpoints', () => {
  it('accepts a local endpoint outside production', () => {
    expect(webhookUrl('https://lis.example.com/spandan/events')).toBe(
      'https://lis.example.com/spandan/events',
    )
    expect(webhookUrl('http://127.0.0.1:4000/hook')).toBe('http://127.0.0.1:4000/hook')
    expect(webhookUrl('ftp://lis.example.com/hook')).toBeNull()
    expect(webhookUrl('file:///etc/passwd')).toBeNull()
  })

  it('refuses private hosts, plain http, and credentials in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    try {
      expect(webhookUrl('https://lis.example.com/hook')).toBe('https://lis.example.com/hook')
      expect(webhookUrl('http://lis.example.com/hook')).toBeNull()
      expect(webhookUrl('http://127.0.0.1/hook')).toBeNull()
      expect(webhookUrl('https://localhost/hook')).toBeNull()
      expect(webhookUrl('https://192.168.1.4/hook')).toBeNull()
      expect(webhookUrl('https://user:pass@lis.example.com/hook')).toBeNull()
      expect(webhookUrl('ftp://lis.example.com/hook')).toBeNull()
      expect(webhookUrl('not a url')).toBeNull()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('recognises private address ranges', () => {
    for (const host of ['10.1.2.3', '172.20.0.1', '169.254.1.1', '100.64.0.1', '::1', 'fd00::1']) {
      expect(isPrivateHost(host), host).toBe(true)
    }
    for (const host of ['8.8.8.8', 'lis.example.com', '172.32.0.1']) {
      expect(isPrivateHost(host), host).toBe(false)
    }
  })
})
