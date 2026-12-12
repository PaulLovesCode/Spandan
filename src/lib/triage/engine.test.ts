import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { evaluateTriage } from './engine'
import { RULE_VERSION, TRIAGE_THRESHOLDS, type TriageInput } from './rules'

/**
 * A hash of the threshold table per rule version. Editing a threshold changes
 * the hash and fails the test; the only correct fix is a new version entry and
 * a bump of RULE_VERSION (ADR-026).
 */
const THRESHOLD_HASHES: Record<string, string> = {
  '2026-12-12.1': '1af3eb8048d37226e1ee03003925ec0de472dc28bee1e3f73152f64529483c36',
}

const base: TriageInput = {
  status: 'analysed',
  measurements: { hr: 72, pr: 160, qrs: 90, qtc_bazett: 410, axis_qrs: 30 },
  findings: [],
  stByLead: { I: 0, II: 0, V2: 0, V5: 0 },
  qualityScore: 85,
}

const input = (overrides: Partial<TriageInput>): TriageInput => ({ ...base, ...overrides })

describe('threshold version lock', () => {
  it('pins the threshold table to the current rule version', () => {
    const hash = createHash('sha256').update(JSON.stringify(TRIAGE_THRESHOLDS)).digest('hex')
    expect(THRESHOLD_HASHES[RULE_VERSION]).toBe(hash)
  })
})

describe('evaluateTriage', () => {
  it('returns green with the rule version when nothing is abnormal', () => {
    const result = evaluateTriage(base)
    expect(result.level).toBe('green')
    expect(result.reasonCodes).toEqual([])
    expect(result.ruleVersion).toBe(RULE_VERSION)
  })

  describe('red rules', () => {
    it('flags contiguous anterior ST elevation as stemi_pattern', () => {
      const result = evaluateTriage(input({ stByLead: { V2: 0.25, V3: 0.3 } }))
      expect(result.level).toBe('red')
      expect(result.reasonCodes).toContain('stemi_pattern')
    })

    it('does not flag isolated or sub-threshold ST elevation', () => {
      expect(evaluateTriage(input({ stByLead: { V2: 0.05, V3: 0.05 } })).level).toBe('green')
      expect(evaluateTriage(input({ stByLead: { V2: 0.3, V3: 0.05 } })).level).toBe('green')
    })

    it('flags a VT finding as ventricular_tachycardia', () => {
      const result = evaluateTriage(input({ findings: [{ code: 'vt', confidence: 0.7 }] }))
      expect(result.level).toBe('red')
      expect(result.reasonCodes).toContain('ventricular_tachycardia')
    })

    it('does not flag a normal-rate narrow-complex tracing as VT', () => {
      const result = evaluateTriage(input({ measurements: { hr: 80, qrs: 90 } }))
      expect(result.level).not.toBe('red')
    })

    it('flags a heart rate below 40 as severe_bradycardia', () => {
      const result = evaluateTriage(input({ measurements: { hr: 35 } }))
      expect(result.level).toBe('red')
      expect(result.reasonCodes).toContain('severe_bradycardia')
    })

    it('does not flag 45 bpm as severe bradycardia', () => {
      expect(evaluateTriage(input({ measurements: { hr: 45 } })).level).not.toBe('red')
    })

    it('flags AF at 160 bpm as rapid_af', () => {
      const result = evaluateTriage(input({ rhythm: 'af', measurements: { hr: 160 } }))
      expect(result.level).toBe('red')
      expect(result.reasonCodes).toContain('rapid_af')
    })

    it('does not flag AF at 90 bpm as rapid_af', () => {
      expect(evaluateTriage(input({ rhythm: 'af', measurements: { hr: 90 } })).level).not.toBe(
        'red',
      )
    })

    it('flags a high-grade AV block finding', () => {
      const result = evaluateTriage(
        input({ findings: [{ code: 'av_block_high_grade', confidence: 0.6 }] }),
      )
      expect(result.level).toBe('red')
      expect(result.reasonCodes).toContain('high_grade_av_block')
    })

    it('does not flag a first-degree block as high-grade', () => {
      const result = evaluateTriage(
        input({ findings: [{ code: 'av_block_first_degree', confidence: 0.6 }] }),
      )
      expect(result.level).not.toBe('red')
    })
  })

  describe('unknown', () => {
    it('never turns cannot_assess into green', () => {
      const result = evaluateTriage(input({ status: 'cannot_assess' }))
      expect(result.level).toBe('unknown')
      expect(result.reasonCodes).toContain('cannot_assess')
    })

    it('treats a low quality score as unknown', () => {
      const result = evaluateTriage(input({ qualityScore: 20 }))
      expect(result.level).toBe('unknown')
      expect(result.reasonCodes).toContain('low_quality')
    })

    it('treats an empty payload as unknown, not green', () => {
      const result = evaluateTriage({ status: 'analysed', measurements: {}, findings: [] })
      expect(result.level).toBe('unknown')
      expect(result.reasonCodes).toContain('insufficient_coverage')
    })
  })

  describe('amber rules', () => {
    it('flags tachycardia above 100 bpm', () => {
      expect(evaluateTriage(input({ measurements: { hr: 120 } })).level).toBe('amber')
    })

    it('flags bradycardia between 40 and 50 bpm', () => {
      expect(evaluateTriage(input({ measurements: { hr: 45 } })).level).toBe('amber')
    })

    it('flags a wide QRS', () => {
      expect(evaluateTriage(input({ measurements: { qrs: 140 } })).level).toBe('amber')
    })

    it('flags a prolonged PR', () => {
      expect(evaluateTriage(input({ measurements: { pr: 240 } })).level).toBe('amber')
    })

    it('flags a prolonged QTc', () => {
      expect(evaluateTriage(input({ measurements: { qtc_bazett: 480 } })).level).toBe('amber')
    })

    it('flags QRS axis deviation', () => {
      expect(evaluateTriage(input({ measurements: { axis_qrs: 120 } })).level).toBe('amber')
    })

    it('flags contiguous ST depression', () => {
      const result = evaluateTriage(input({ stByLead: { V2: -0.25, V3: -0.25 } }))
      expect(result.level).toBe('amber')
      expect(result.reasonCodes).toContain('st_depression')
    })
  })

  it('lets a red rule win over cannot_assess and amber', () => {
    const result = evaluateTriage(
      input({ status: 'cannot_assess', measurements: { hr: 35, qtc_bazett: 480 } }),
    )
    expect(result.level).toBe('red')
  })
})
