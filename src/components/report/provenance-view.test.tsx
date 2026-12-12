import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProvenanceView } from '@/components/report/provenance-view'
import { payloadHash } from '@/lib/report/hash'
import type { ProvenanceRecord } from '@/lib/report/provenance'
import { syntheticReportPayload } from '@/test/fixtures/report-payload'

const payload = syntheticReportPayload()

function record(overrides: Partial<ProvenanceRecord> = {}): ProvenanceRecord {
  return {
    reportId: payload.meta.reportId,
    issuedAt: payload.meta.generatedAt,
    status: 'ai_only',
    reviewerName: null,
    reviewerRegNo: null,
    payloadHash: payloadHash(payload),
    ...overrides,
  }
}

describe('public provenance page', () => {
  it('shows report id, issue date, hash, and the unverified state', () => {
    const html = renderToStaticMarkup(<ProvenanceView record={record()} />)
    expect(html).toContain('rpt_01')
    expect(html).toContain(payloadHash(payload))
    expect(html).toContain('AI-generated, not reviewed by a doctor')
    expect(html).toContain('does not show any clinical content')
  })

  it('shows the reviewer only for a verified record', () => {
    const html = renderToStaticMarkup(
      <ProvenanceView
        record={record({
          status: 'verified',
          reviewerName: 'Synthetic Rao',
          reviewerRegNo: 'KA-00000',
        })}
      />,
    )
    expect(html).toContain('Synthetic Rao')
    expect(html).toContain('KA-00000')
    expect(html).not.toContain('AI-generated, not reviewed by a doctor')
  })

  it('never shows the patient, findings, or measurements', () => {
    const html = renderToStaticMarkup(<ProvenanceView record={record()} />)
    for (const clinical of [
      payload.patient.displayName,
      payload.patient.patientRef,
      payload.findings[0]?.label ?? '',
      payload.measurements[0]?.label ?? '',
    ]) {
      if (clinical) expect(html).not.toContain(clinical)
    }
  })
})
