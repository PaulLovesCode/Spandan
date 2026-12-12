import { reportPayloadSchema, type ReportPayload } from '@/lib/report/payload'

/** Synthetic T-016/T-017 fixture. No real patient data. */
export function syntheticReportPayload(overrides: Record<string, unknown> = {}): ReportPayload {
  const raw = {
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
        refRange: '60-100',
        source: 'ai' as const,
      },
      {
        code: 'qt',
        label: 'QT interval',
        value: null,
        unit: 'ms',
        refRange: '350-440',
        source: 'ai' as const,
      },
    ],
    machineImpression: { text: 'Sinus rhythm. HR 78.', confidence: 0.9, pages: [1] },
    findings: [
      {
        code: 'sinus',
        label: 'Synthetic finding',
        severity: 'info' as const,
        confidence: 0.8,
      },
    ],
    triage: { level: 'green' as const, reasonCodes: [], nextStep: 'Keep your regular check-ups.' },
    review: null,
    limitations: ['Public data is not Indian data.'],
    disclaimers: ['AI-assisted analysis, not a diagnosis.'],
  }
  return reportPayloadSchema.parse({ ...raw, ...overrides })
}

export function verifiedReportPayload(): ReportPayload {
  return syntheticReportPayload({
    meta: {
      reportId: 'rpt_02',
      kind: 'clinic',
      language: 'en-IN',
      generatedAt: '2026-12-12T10:00:00+05:30',
      status: 'verified',
      modelVersion: 'stub-0.1',
      coverage: 'full',
      confidence: 0.8,
      qrToken: 'tok_02',
    },
    review: {
      reviewerName: 'Synthetic Rao',
      reviewerRegNo: 'KA-00000',
      reviewedAt: '2026-12-12T11:00:00+05:30',
      decision: 'verified',
      notes: null,
    },
  })
}
