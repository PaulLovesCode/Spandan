import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PatientTimeline } from '@/components/patients/timeline'
import type { PatientTimeline as PatientTimelineData, TimelineStudy } from '@/lib/patients'
import type { ReportPayload } from '@/lib/report/payload'
import { syntheticReportPayload } from '@/test/fixtures/report-payload'

const at = new Date('2026-12-12T10:00:00+05:30')

const patient: PatientTimelineData['patient'] = {
  id: 'pat_01',
  fullName: 'Synthetic Patient',
  externalRef: 'REF-001',
  ageYears: 41,
  sex: 'FEMALE',
  phone: null,
  createdAt: at,
}

function study(
  report: ReportPayload | null,
  overrides: Partial<TimelineStudy> = {},
): TimelineStudy {
  return {
    id: 'study_01',
    inputType: 'PDF',
    status: 'ANALYSED',
    failureCode: null,
    capturedAt: null,
    createdAt: at,
    quality: { verdict: 'ok', reasons: [] },
    run: report ? { id: 'run_01', modelVersion: 'stub-0.1', createdAt: at, report } : null,
    reviews: [],
    ...overrides,
  }
}

describe('patient timeline', () => {
  it('shows triage, findings with severity words, quality, and the reviewer', () => {
    const html = renderToStaticMarkup(
      <PatientTimeline
        patient={patient}
        studies={[
          study(syntheticReportPayload(), {
            reviews: [
              {
                action: 'VERIFY',
                notes: 'Synthetic review note.',
                decidedAt: at,
                reviewerName: 'Synthetic Rao',
              },
            ],
          }),
        ]}
      />,
    )

    expect(html).toContain('Nothing urgent found')
    expect(html).toContain('Information: Synthetic finding')
    expect(html).toContain('80%')
    expect(html).toContain('Image quality passed')
    expect(html).toContain('Reviewed and verified')
    expect(html).toContain('Synthetic Rao')
    expect(html).toContain('AI-assisted analysis, not a diagnosis')
    expect(html).not.toMatch(/\bnormal\b|\bhealthy\b|no abnormality/i)
  })

  it('renders cannot_assess as unknown with no confidence and no green verdict', () => {
    const payload = syntheticReportPayload({
      meta: {
        ...syntheticReportPayload().meta,
        coverage: 'cannot_assess',
        confidence: null,
      },
      findings: [],
      triage: {
        level: 'unknown',
        reasonCodes: ['cannot_assess'],
        nextStep: 'Upload a clearer recording.',
      },
    })
    const html = renderToStaticMarkup(
      <PatientTimeline patient={patient} studies={[study(payload)]} />,
    )

    expect(html).toContain('Cannot assess')
    expect(html).toContain('Upload a clearer recording.')
    expect(html).not.toContain('Nothing urgent found')
  })

  it('shows a retake reason and an empty state without a study', () => {
    const retake = renderToStaticMarkup(
      <PatientTimeline
        patient={patient}
        studies={[
          study(null, {
            status: 'FAILED',
            failureCode: 'quality_too_low',
            quality: { verdict: 'retake', reasons: ['blurry', 'glaring'] },
          }),
        ]}
      />,
    )
    expect(retake).toContain('Retake needed')
    expect(retake).toContain('photo is blurry, glare on the page')
    expect(retake).toContain('No analysis. The recording could not be processed.')

    const empty = renderToStaticMarkup(<PatientTimeline patient={patient} studies={[]} />)
    expect(empty).toContain('No ECG for Synthetic Patient yet')
  })
})
