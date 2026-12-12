import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { prisma } from '@/lib/db'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'

export const WEBHOOK_EVENTS = ['study.quality_checked', 'study.failed'] as const
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

export const SIGNATURE_HEADER = 'x-spandan-signature'
export const TIMESTAMP_HEADER = 'x-spandan-timestamp'

export type WebhookSummary = {
  id: string
  url: string
  secret: string
  events: WebhookEvent[]
  active: boolean
  createdAt: Date
}

export class WebhookError extends Error {
  constructor(readonly code: 'invalid' | 'not_found') {
    super(code)
    this.name = 'WebhookError'
  }
}

export function isWebhookEvent(value: string): value is WebhookEvent {
  return (WEBHOOK_EVENTS as readonly string[]).includes(value)
}

/**
 * Blocks the obvious SSRF targets. A hostname that resolves later to a private
 * address still gets through; the worker is not on a shared network today.
 * shortcut: no DNS resolution check, add it before webhooks leave the pilot.
 */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return true
  if (host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    return true
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) return true

  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!v4) return false
  const a = Number(v4[1])
  const b = Number(v4[2])
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}

/** Returns the normalised URL, or null when the endpoint must be refused. */
export function webhookUrl(raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.username || url.password) return null
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  // A local endpoint is useful in development; a deployed instance is always
  // production and accepts only public https.
  if (process.env.NODE_ENV !== 'production') return url.toString()
  if (url.protocol !== 'https:' || isPrivateHost(url.hostname)) return null
  return url.toString()
}

export function signWebhook(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`
}

/**
 * Sample verifier for labs. Rejects a stale timestamp (five minutes) and any
 * body or signature changed in transit.
 */
export function verifyWebhookSignature(input: {
  secret: string
  timestamp: string
  body: string
  signature: string
  toleranceSeconds?: number
  now?: number
}): boolean {
  if (!/^\d{1,12}$/.test(input.timestamp)) return false
  const tolerance = (input.toleranceSeconds ?? 300) * 1000
  if (Math.abs((input.now ?? Date.now()) - Number(input.timestamp) * 1000) > tolerance) {
    return false
  }
  const expected = Buffer.from(signWebhook(input.secret, input.timestamp, input.body))
  const supplied = Buffer.from(input.signature)
  return expected.length === supplied.length && timingSafeEqual(expected, supplied)
}

export async function listWebhookEndpoints(orgId: string): Promise<WebhookSummary[]> {
  const endpoints = await withOrg(orgId, (tx) =>
    tx.webhookEndpoint.findMany({ where: { orgId }, orderBy: { createdAt: 'desc' } }),
  )
  return endpoints.map((endpoint) => ({
    id: endpoint.id,
    url: endpoint.url,
    secret: endpoint.secret,
    events: endpoint.events.filter(isWebhookEvent),
    active: endpoint.active,
    createdAt: endpoint.createdAt,
  }))
}

export async function createWebhookEndpoint(
  orgId: string,
  userId: string,
  input: { url: string; events: string[] },
): Promise<void> {
  const url = webhookUrl(input.url)
  const events = [...new Set(input.events)]
  if (!url || events.length === 0 || !events.every(isWebhookEvent)) {
    throw new WebhookError('invalid')
  }

  await withOrg(orgId, async (tx) => {
    const endpoint = await tx.webhookEndpoint.create({
      data: { orgId, url, secret: randomBytes(32).toString('hex'), events },
    })
    await writeAudit(
      tx,
      { orgId, userId },
      {
        action: 'webhook.create',
        targetType: 'webhook_endpoint',
        targetId: endpoint.id,
        meta: { events: events.join(',') },
      },
    )
  })
}

export async function deleteWebhookEndpoint(
  orgId: string,
  endpointId: string,
  userId: string,
): Promise<void> {
  await withOrg(orgId, async (tx) => {
    const removed = await tx.webhookEndpoint.deleteMany({ where: { id: endpointId, orgId } })
    if (removed.count === 0) throw new WebhookError('not_found')
    await writeAudit(
      tx,
      { orgId, userId },
      { action: 'webhook.delete', targetType: 'webhook_endpoint', targetId: endpointId },
    )
  })
}

/**
 * One attempt per endpoint. A failure is logged, not retried yet.
 * shortcut: add a webhook_delivery table with the documented exponential
 * backoff before a lab depends on delivery.
 */
export async function deliverStudyWebhook(
  orgId: string,
  event: WebhookEvent,
  studyId: string,
  data: { verdict?: string; reason?: string } = {},
): Promise<void> {
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { orgId, active: true, events: { has: event } },
    select: { id: true, url: true, secret: true },
  })
  if (endpoints.length === 0) return

  const timestamp = Math.floor(Date.now() / 1000).toString()
  const body = JSON.stringify({
    event,
    createdAt: new Date().toISOString(),
    study: { id: studyId, ...data },
  })

  await Promise.allSettled(
    endpoints.map(async (endpoint) => {
      try {
        const response = await fetch(endpoint.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            [TIMESTAMP_HEADER]: timestamp,
            [SIGNATURE_HEADER]: signWebhook(endpoint.secret, timestamp, body),
          },
          body,
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) throw new Error(`status ${response.status}`)
      } catch (error) {
        console.error('[webhook] delivery failed', endpoint.id, (error as Error).message)
      }
    }),
  )
}
