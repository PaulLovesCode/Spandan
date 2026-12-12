import fs from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ClinicReport, ConsumerReport, LabReport } from '@/components/report/renderers'
import { DISCLAIMERS } from '@/lib/disclaimers'
import { reportPayloadSchema, type ReportPayload } from '@/lib/report/payload'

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

const render = (payload: ReportPayload, kind: 'consumer' | 'clinic' | 'lab' = 'consumer') => {
  const html = renderToStaticMarkup(
    kind === 'consumer' ? (
      <ConsumerReport payload={payload} page={2} totalPages={3} />
    ) : kind === 'clinic' ? (
      <ClinicReport payload={payload} page={2} totalPages={3} />
    ) : (
      <LabReport payload={payload} page={2} totalPages={3} />
    ),
  )
  return html.replaceAll('&#x27;', "'").replaceAll('&quot;', '"')
}

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1

const verified = () =>
  make({
    meta: { ...raw().meta, status: 'verified' },
    review: {
      reviewerName: 'Synthetic Rao',
      reviewerRegNo: 'KA-00000',
      reviewedAt: '2026-12-12T11:00:00+05:30',
      decision: 'verified',
      notes: null,
    },
  })

describe('report renderers', () => {
  it('puts the unverified label on every unverified renderer', () => {
    for (const kind of ['consumer', 'clinic', 'lab'] as const) {
      const html = render(make(), kind)
      expect(html).toContain(DISCLAIMERS.unverifiedLabel)
    }
  })

  it('shows reviewer name, registration, and time only when verified', () => {
    const html = render(verified(), 'clinic')
    expect(html).toContain('Reviewed by Dr. Synthetic Rao, KA-00000')
    expect(html).not.toContain(DISCLAIMERS.unverifiedLabel)
  })

  it('refuses to render a forged verified payload as verified', () => {
    const forged = { ...make(), meta: { ...raw().meta, status: 'verified' } } as ReportPayload
    const html = render(forged, 'clinic')
    expect(html).toContain(DISCLAIMERS.unverifiedLabel)
    expect(html).not.toContain('Reviewed by Dr.')
  })

  it('renders cannot_assess as unknown triage with no findings list', () => {
    const payload = make({
      meta: { ...raw().meta, coverage: 'cannot_assess', confidence: null },
      triage: {
        level: 'unknown',
        reasonCodes: ['flatline'],
        nextStep: 'Please show this to a doctor.',
      },
      findings: [{ code: 'sinus', label: 'Synthetic finding', severity: 'info', confidence: 0.5 }],
    })
    const html = render(payload)
    expect(html).toContain('Cannot assess')
    expect(html).not.toContain('What the analysis found')
    expect(html).not.toContain('Synthetic finding')
  })

  it('renders a missing measurement as an em dash, never 0, NaN, or undefined', () => {
    const html = render(make())
    expect(html).toContain('QT interval')
    expect(html).toContain('— ms')
    expect(html).not.toMatch(/NaN|undefined/)
  })

  it('keeps page number and report ID on every page footer', () => {
    const html = render(make())
    expect(html).toContain('Report rpt_01')
    expect(html).toContain('Page 2 of 3')
  })

  it('keeps triage legible without colour: icon and text are both present', () => {
    const html = render(make())
    expect(html).toContain('Nothing urgent found')
    expect(html).toContain('<svg')
  })

  it('renders exactly one disclaimer set from the compliance module', () => {
    const consumer = render(make())
    expect(count(consumer, DISCLAIMERS.consumerTop)).toBe(1)
    expect(count(consumer, DISCLAIMERS.consumerFooter)).toBe(1)

    const clinic = render(make(), 'clinic')
    expect(count(clinic, DISCLAIMERS.clinic)).toBe(1)
  })

  it('ships A4 print styles for the report sheets', () => {
    const css = fs.readFileSync('src/app/globals.css', 'utf8')
    expect(css).toMatch(/@page\s*\{[^}]*size:\s*A4/)
    expect(css).toContain('.report-page')
  })

  it('locks the consumer layout for every launch locale', () => {
    for (const language of ['en-IN', 'hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'mr-IN']) {
      const html = render(make({ meta: { ...raw().meta, language } }))
      expect(html).toMatchSnapshot(language)
    }
  })
})
