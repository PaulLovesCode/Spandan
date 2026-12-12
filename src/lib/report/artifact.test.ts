import { describe, expect, it } from 'vitest'
import { buildReportArtifact } from '@/lib/report/artifact'
import { payloadHash } from '@/lib/report/hash'
import { provenanceUrl, readProvenance, signProvenance } from '@/lib/report/provenance'
import { syntheticReportPayload, verifiedReportPayload } from '@/test/fixtures/report-payload'

const SECRET = 'test-report-token-secret-32-chars-min'
const ORIGIN = 'https://spandan.example'
const options = { secret: SECRET, origin: ORIGIN }

describe('report artifact', () => {
  it('prints a PDF whose QR token resolves to the unverified provenance record', async () => {
    const payload = syntheticReportPayload()
    const artifact = await buildReportArtifact(payload, options)

    expect(artifact.pdf.ok).toBe(true)
    expect(artifact.verificationUrl).toBe(provenanceUrl(ORIGIN, artifact.token))
    expect(artifact.qrSvg).toContain('<svg')

    const record = readProvenance(artifact.token, SECRET)
    expect(record).toEqual({
      reportId: payload.meta.reportId,
      issuedAt: payload.meta.generatedAt,
      status: 'ai_only',
      reviewerName: null,
      reviewerRegNo: null,
      payloadHash: payloadHash(payload),
    })
  }, 60_000)

  it('carries the reviewer only for a verified report', async () => {
    const payload = verifiedReportPayload()
    const artifact = await buildReportArtifact(payload, options)
    const record = readProvenance(artifact.token, SECRET)

    expect(record?.status).toBe('verified')
    expect(record?.reviewerName).toBe('Synthetic Rao')
    expect(record?.reviewerRegNo).toBe('KA-00000')
    expect(artifact.pdf.ok).toBe(true)
  }, 60_000)

  it('keeps patient and findings out of the public token', async () => {
    const payload = syntheticReportPayload()
    const artifact = await buildReportArtifact(payload, options)
    const decoded = Buffer.from(artifact.token.split('.')[0] ?? '', 'base64url').toString('utf8')

    expect(decoded).not.toContain(payload.patient.displayName)
    expect(decoded).not.toContain(payload.patient.patientRef)
    expect(decoded).not.toContain(payload.findings[0]?.label ?? '')
  }, 60_000)

  it('refuses to sign with a short secret', () => {
    expect(() =>
      signProvenance(
        {
          reportId: 'rpt_01',
          issuedAt: '2026-12-12T10:00:00+05:30',
          status: 'ai_only',
          reviewerName: null,
          reviewerRegNo: null,
          payloadHash: payloadHash(syntheticReportPayload()),
        },
        'too-short',
      ),
    ).toThrow()
  })
})
