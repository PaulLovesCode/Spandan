import {
  RULE_VERSION,
  TRIAGE_RULES,
  TRIAGE_THRESHOLDS,
  type TriageInput,
  type TriageResult,
} from './rules'

/**
 * Applies the versioned table. Precedence: a red rule always wins (sensitivity
 * beats specificity), then cannot-assess input is `unknown` and never green,
 * then amber, then green. The rule version travels with every result so an
 * alert can be traced to the table that produced it.
 */
export function evaluateTriage(input: TriageInput): TriageResult {
  const reds = TRIAGE_RULES.filter((rule) => rule.level === 'red' && rule.test(input))
  if (reds.length > 0) {
    return { level: 'red', reasonCodes: reds.map((rule) => rule.code), ruleVersion: RULE_VERSION }
  }

  const unknown = assessUnknown(input)
  if (unknown.length > 0) {
    return { level: 'unknown', reasonCodes: unknown, ruleVersion: RULE_VERSION }
  }

  const ambers = TRIAGE_RULES.filter((rule) => rule.level === 'amber' && rule.test(input))
  if (ambers.length > 0) {
    return {
      level: 'amber',
      reasonCodes: ambers.map((rule) => rule.code),
      ruleVersion: RULE_VERSION,
    }
  }

  return { level: 'green', reasonCodes: [], ruleVersion: RULE_VERSION }
}

function assessUnknown(input: TriageInput): string[] {
  if (input.status === 'cannot_assess') return ['cannot_assess']
  if (
    typeof input.qualityScore === 'number' &&
    input.qualityScore < TRIAGE_THRESHOLDS.minQualityScore
  ) {
    return ['low_quality']
  }
  const hasMeasurements = Object.values(input.measurements ?? {}).some(
    (value) => typeof value === 'number' && Number.isFinite(value),
  )
  const hasFindings = (input.findings ?? []).length > 0
  const hasSt = Object.keys(input.stByLead ?? {}).length > 0
  return hasMeasurements || hasFindings || hasSt ? [] : ['insufficient_coverage']
}
