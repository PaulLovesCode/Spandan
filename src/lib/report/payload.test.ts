import { describe, expect, it } from 'vitest'
import { isVerified, reportPayloadSchema, type ReportPayload } from './payload'

const raw = () => ({
  meta: {
    reportId: 'rpt_01',
    kind: 'consumer' as const,
    language: 'en-IN',
    generatedAt: '2026-12-12T10:00:00+05:30',
    status: 'ai_only' as const,
    modelVersion: 'stub-0.1',
    coverage: 'full' as const,
    confidence: 0.8,
    qrToken: 'tok_01',
  },
  patient: {
    displayName: 'Synthetic Patient',
    ageYears: 41,
    sex: 'female' as const,
    patientRef: 'P-001',
    recordedAt: '2026-12-12T09:50:00+05:30',
  },
  technical: {
    source: 'photo' as const,
    deviceLabel: null,
    paperSpeedMmPerSec: 25 as const,
    gainMmPerMv: 10 as const,
    leads: ['I', 'II', 'V1'],
    samplingHz: null,
    durationSec: null,
    filters: null,
  },
  measurements: [
    {
      code: 'hr',
      label: 'Heart rate',
      value: 78,
      unit: 'bpm',
      refRange: '60–100',
      source: 'ai' as const,
    },
    {
      code: 'qt',
      label: 'QT interval',
      value: null,
      unit: 'ms',
      refRange: '350–440',
      source: 'ai' as const,
    },
  ],
  machineImpression: { text: 'Sinus rhythm. HR 78.', confidence: 0.9, pages: [1] },
  findings: [{ code: 'sinus', label: 'Sinus rhythm', severity: 'info' as const, confidence: 0.8 }],
  triage: { level: 'green' as const, reasonCodes: [], nextStep: 'Keep your regular check-ups.' },
  review: null,
  limitations: ['Public data is not Indian data.'],
  disclaimers: ['AI-assisted analysis, not a diagnosis.'],
})

const make = (overrides: Record<string, unknown> = {}): ReportPayload =>
  reportPayloadSchema.parse({ ...raw(), ...overrides })

describe('report payload', () => {
  it('accepts a complete ai-only report', () => {
    const payload = make()
    expect(payload.meta.status).toBe('ai_only')
    expect(payload.measurements[1]?.value).toBeNull()
  })

  it('accepts a fully reviewed report', () => {
    const payload = make({
      meta: { ...raw().meta, status: 'verified' },
      review: {
        reviewerName: 'Synthetic Rao',
        reviewerRegNo: 'KA-00000',
        reviewedAt: '2026-12-12T11:00:00+05:30',
        decision: 'verified',
        notes: null,
      },
    })
    expect(isVerified(payload)).toBe(true)
  })

  it('accepts an overridden report as reviewed', () => {
    const payload = make({
      meta: { ...raw().meta, status: 'verified' },
      review: {
        reviewerName: 'Synthetic Rao',
        reviewerRegNo: 'KA-00000',
        reviewedAt: '2026-12-12T11:00:00+05:30',
        decision: 'overridden',
        notes: 'Rate corrected after review.',
      },
    })
    expect(isVerified(payload)).toBe(true)
  })

  it('rejects verified without a reviewer record', () => {
    expect(() => make({ meta: { ...raw().meta, status: 'verified' } })).toThrow(/verified report/)
  })

  it('rejects verified when a reviewer field is missing', () => {
    expect(() =>
      make({
        meta: { ...raw().meta, status: 'verified' },
        review: {
          reviewerName: null,
          reviewerRegNo: 'KA-00000',
          reviewedAt: '2026-12-12T11:00:00+05:30',
          decision: 'verified',
          notes: null,
        },
      }),
    ).toThrow(/verified report/)
  })

  it('rejects cannot_assess with a confidence value', () => {
    expect(() =>
      make({ meta: { ...raw().meta, coverage: 'cannot_assess', confidence: 0.4 } }),
    ).toThrow(/confidence must be null/)
  })

  it('rejects non-finite measurement values', () => {
    expect(() =>
      make({
        measurements: [
          { code: 'hr', label: 'Heart rate', value: Number.NaN, unit: 'bpm', source: 'ai' },
        ],
      }),
    ).toThrow()
  })

  it('treats a forged verified status without a review as unverified', () => {
    const forged = { ...make(), meta: { ...raw().meta, status: 'verified' } } as ReportPayload
    expect(isVerified(forged)).toBe(false)
  })
})
