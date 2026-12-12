import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TriageBlock, TRIAGE_META } from '@/components/report/renderers'
import type { ReportPayload, TriageLevel } from '@/lib/report/payload'
import { syntheticReportPayload } from '@/test/fixtures/report-payload'

function makePayload(level: TriageLevel): ReportPayload {
  const base = syntheticReportPayload()
  return {
    ...base,
    meta: {
      ...base.meta,
      coverage: level === 'unknown' ? 'cannot_assess' : 'full',
      confidence: level === 'unknown' ? null : base.meta.confidence,
    },
    triage: {
      ...base.triage,
      level,
      nextStep: `Next step for ${level}`,
    },
  }
}

describe('WCAG 2.2 AA & grayscale triage invariants', () => {
  it('renders distinct non-colour text labels and aria-labels for every triage level', () => {
    const levels: TriageLevel[] = ['red', 'amber', 'green', 'unknown']
    const labels = new Set<string>()

    for (const level of levels) {
      const html = renderToStaticMarkup(createElement(TriageBlock, { payload: makePayload(level) }))
      expect(html).toContain(`aria-label="Triage: ${TRIAGE_META[level].label}"`)
      expect(html).toContain(TRIAGE_META[level].label)
      expect(html).toContain('<svg')
      labels.add(TRIAGE_META[level].label)
    }

    // Every triage level has a unique text label, so colour is never the only signal.
    expect(labels.size).toBe(4)
  })
})
