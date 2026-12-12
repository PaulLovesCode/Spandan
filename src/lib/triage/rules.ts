/**
 * Triage rules, versioned. Thresholds live here and nowhere else; the test in
 * `engine.test.ts` pins a hash of this object to the rule version, so editing a
 * threshold without bumping the version fails CI.
 *
 * Copies the table in docs/REPORT_SPEC.md §3. Green is never a verdict: it only
 * means nothing urgent was found in the input we could read.
 */
export const RULE_VERSION = '2026-12-12.1'

export const TRIAGE_THRESHOLDS = {
  /** Red: 60 / HR, below this is severe bradycardia. */
  severeBradycardiaHr: 40,
  /** Red: AF with a ventricular rate at or above this is rapid AF. */
  rapidAfHr: 150,
  /** VT is confirmed by a finding; wide complex plus tachycardia supports it. */
  vtMinHr: 100,
  vtMinQrsMs: 120,
  /** STEMI: contiguous ST elevation in mV, limb vs precordial. */
  stemiLimbMv: 0.1,
  stemiPrecordialMv: 0.2,
  /** Amber: rate and interval bands. */
  tachycardiaHr: 100,
  bradycardiaHr: 50,
  prolongedQrsMs: 120,
  prolongedPrMs: 200,
  prolongedQtcMs: 460,
  axisQrsMin: -30,
  axisQrsMax: 90,
  /** Amber: ST depression, same limb/precordial split as elevation. */
  depressionLimbMv: -0.1,
  depressionPrecordialMv: -0.2,
  /** Below this score the input cannot be assessed. */
  minQualityScore: 40,
} as const

export type TriageLevel = 'red' | 'amber' | 'green' | 'unknown'

export type TriageInput = {
  status: 'analysed' | 'cannot_assess'
  measurements?: Record<string, number | null | undefined>
  rhythm?: string | null
  findings?: { code: string; confidence: number }[]
  stByLead?: Record<string, number>
  qualityScore?: number | null
}

export type TriageResult = {
  level: TriageLevel
  reasonCodes: string[]
  ruleVersion: string
}

type Rule = {
  code: string
  level: Exclude<TriageLevel, 'green'>
  test: (input: TriageInput) => boolean
}

const LIMB_LEADS = ['I', 'II', 'III', 'AVR', 'AVL', 'AVF']
const CONTIGUOUS_GROUPS = [
  ['V1', 'V2', 'V3', 'V4'],
  ['I', 'AVL', 'V5', 'V6'],
  ['II', 'III', 'AVF'],
]

const number = (input: TriageInput, code: string): number | null => {
  const value = input.measurements?.[code]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

const hasFinding = (input: TriageInput, code: string): boolean =>
  (input.findings ?? []).some((finding) => finding.code === code)

const upper = (value: string): string => value.trim().toUpperCase()

function contiguousLeads(
  stByLead: Record<string, number>,
  threshold: (lead: string) => number,
  direction: 'elevation' | 'depression',
): string[] {
  const byLead = new Map(Object.entries(stByLead).map(([lead, value]) => [upper(lead), value]))
  return CONTIGUOUS_GROUPS.flatMap((group) => {
    const hits = group.filter((lead) => {
      const value = byLead.get(lead)
      if (value === undefined) return false
      return direction === 'elevation' ? value >= threshold(lead) : value <= threshold(lead)
    })
    return hits.length >= 2 ? hits : []
  })
}

const stemiThreshold = (lead: string): number =>
  LIMB_LEADS.includes(lead) ? TRIAGE_THRESHOLDS.stemiLimbMv : TRIAGE_THRESHOLDS.stemiPrecordialMv

const depressionThreshold = (lead: string): number =>
  LIMB_LEADS.includes(lead)
    ? TRIAGE_THRESHOLDS.depressionLimbMv
    : TRIAGE_THRESHOLDS.depressionPrecordialMv

export const TRIAGE_RULES: Rule[] = [
  {
    code: 'stemi_pattern',
    level: 'red',
    test: (input) => contiguousLeads(input.stByLead ?? {}, stemiThreshold, 'elevation').length >= 2,
  },
  {
    code: 'ventricular_tachycardia',
    level: 'red',
    test: (input) => {
      if (hasFinding(input, 'vt')) return true
      const hr = number(input, 'hr')
      const qrs = number(input, 'qrs')
      return (
        hr !== null &&
        qrs !== null &&
        hr >= TRIAGE_THRESHOLDS.vtMinHr &&
        qrs >= TRIAGE_THRESHOLDS.vtMinQrsMs
      )
    },
  },
  {
    code: 'severe_bradycardia',
    level: 'red',
    test: (input) => {
      const hr = number(input, 'hr')
      return hr !== null && hr < TRIAGE_THRESHOLDS.severeBradycardiaHr
    },
  },
  {
    code: 'rapid_af',
    level: 'red',
    test: (input) => {
      const hr = number(input, 'hr')
      return input.rhythm === 'af' && hr !== null && hr >= TRIAGE_THRESHOLDS.rapidAfHr
    },
  },
  {
    code: 'high_grade_av_block',
    level: 'red',
    test: (input) =>
      hasFinding(input, 'av_block_high_grade') || hasFinding(input, 'av_block_advanced'),
  },
  {
    code: 'tachycardia',
    level: 'amber',
    test: (input) => {
      const hr = number(input, 'hr')
      return hr !== null && hr > TRIAGE_THRESHOLDS.tachycardiaHr
    },
  },
  {
    code: 'bradycardia',
    level: 'amber',
    test: (input) => {
      const hr = number(input, 'hr')
      return (
        hr !== null &&
        hr < TRIAGE_THRESHOLDS.bradycardiaHr &&
        hr >= TRIAGE_THRESHOLDS.severeBradycardiaHr
      )
    },
  },
  {
    code: 'wide_qrs',
    level: 'amber',
    test: (input) => {
      const qrs = number(input, 'qrs')
      return qrs !== null && qrs >= TRIAGE_THRESHOLDS.prolongedQrsMs
    },
  },
  {
    code: 'first_degree_av_block',
    level: 'amber',
    test: (input) => {
      const pr = number(input, 'pr')
      return pr !== null && pr > TRIAGE_THRESHOLDS.prolongedPrMs
    },
  },
  {
    code: 'prolonged_qtc',
    level: 'amber',
    test: (input) => {
      const qtc = number(input, 'qtc_bazett')
      return qtc !== null && qtc > TRIAGE_THRESHOLDS.prolongedQtcMs
    },
  },
  {
    code: 'axis_deviation',
    level: 'amber',
    test: (input) => {
      const axis = number(input, 'axis_qrs')
      return (
        axis !== null &&
        (axis < TRIAGE_THRESHOLDS.axisQrsMin || axis > TRIAGE_THRESHOLDS.axisQrsMax)
      )
    },
  },
  {
    code: 'st_depression',
    level: 'amber',
    test: (input) =>
      contiguousLeads(input.stByLead ?? {}, depressionThreshold, 'depression').length >= 2,
  },
]
