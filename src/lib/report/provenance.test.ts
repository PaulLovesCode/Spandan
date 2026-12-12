import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { payloadHash } from '@/lib/report/hash'
import {
  provenanceUrl,
  readProvenance,
  signProvenance,
  type ProvenanceRecord,
} from '@/lib/report/provenance'
import { provenanceQrSvg } from '@/lib/report/qr'
import { syntheticReportPayload, verifiedReportPayload } from '@/test/fixtures/report-payload'

const SECRET = 'test-report-token-secret-32-chars-min'

function record(overrides: Partial<ProvenanceRecord> = {}): ProvenanceRecord {
  return {
    reportId: 'rpt_01',
    issuedAt: '2026-12-12T10:00:00+05:30',
    status: 'ai_only',
    reviewerName: null,
    reviewerRegNo: null,
    payloadHash: payloadHash(syntheticReportPayload()),
    ...overrides,
  }
}

function forge(body: unknown, secret = SECRET): string {
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url')
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url')
  return `${encoded}.${signature}`
}

describe('payload fingerprint', () => {
  it('does not depend on object key order', () => {
    const payload = syntheticReportPayload()
    const reversed = Object.fromEntries(Object.entries(payload).reverse())
    expect(payloadHash(reversed as typeof payload)).toBe(payloadHash(payload))
  })

  it('changes when a clinical value changes', () => {
    const payload = syntheticReportPayload()
    const changed = syntheticReportPayload({ triage: { ...payload.triage, level: 'amber' } })
    expect(payloadHash(changed)).not.toBe(payloadHash(payload))
  })
})

describe('provenance token', () => {
  it('round-trips a non-clinical record', () => {
    const token = signProvenance(record(), SECRET)
    expect(readProvenance(token, SECRET)).toEqual(record())
  })

  it('round-trips a verified record with the reviewer', () => {
    const verified = record({
      status: 'verified',
      reviewerName: 'Synthetic Rao',
      reviewerRegNo: 'KA-00000',
      payloadHash: payloadHash(verifiedReportPayload()),
    })
    expect(readProvenance(signProvenance(verified, SECRET), SECRET)).toEqual(verified)
  })

  it('rejects a tampered body', () => {
    const token = signProvenance(record(), SECRET)
    const [body, signature] = token.split('.')
    const changed = Buffer.from(
      JSON.stringify({ ...record(), reportId: 'rpt_99' }),
      'utf8',
    ).toString('base64url')
    expect(readProvenance(`${changed}.${signature}`, SECRET)).toBeNull()
    expect(readProvenance(`${body}.${signature}`, SECRET)).toEqual(record())
  })

  it('rejects another secret and malformed tokens', () => {
    const token = signProvenance(record(), SECRET)
    expect(readProvenance(token, 'another-secret-32-characters-long')).toBeNull()
    for (const bad of ['', 'guess', 'a.b.c', `${token}.extra`, 'x'.repeat(5000)]) {
      expect(readProvenance(bad, SECRET)).toBeNull()
    }
  })

  it('rejects a signed token that carries clinical content', () => {
    const token = forge({ ...record(), patientName: 'Synthetic Patient' })
    expect(readProvenance(token, SECRET)).toBeNull()
    const finding = forge({ ...record(), findings: ['Synthetic finding'] })
    expect(readProvenance(finding, SECRET)).toBeNull()
  })

  it('refuses to sign a verified record without a reviewer', () => {
    expect(() => signProvenance(record({ status: 'verified' }), SECRET)).toThrow()
  })
})

describe('QR verification link', () => {
  it('builds an absolute /v/ URL from the public origin', () => {
    expect(provenanceUrl('https://spandan.example/', 'abc.def')).toBe(
      'https://spandan.example/v/abc.def',
    )
    expect(provenanceUrl('https://spandan.example', 'abc.def')).toBe(
      'https://spandan.example/v/abc.def',
    )
  })

  it('renders an SVG QR for the link', () => {
    const svg = provenanceQrSvg('https://spandan.example/v/abc.def')
    expect(svg).toContain('<svg')
    expect(svg).toContain('viewBox')
  })
})
