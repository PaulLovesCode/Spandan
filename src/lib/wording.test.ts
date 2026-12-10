import { describe, expect, it } from 'vitest'
import { DISCLAIMERS } from './disclaimers'
import {
  assertHasDisclaimer,
  assertNoDiagnosticClaim,
  findWordingViolations,
  WordingError,
} from './wording'

describe('wording policy', () => {
  it('passes the shipped consumer disclaimers', () => {
    expect(findWordingViolations(DISCLAIMERS.consumerTop)).toEqual([])
    expect(findWordingViolations(DISCLAIMERS.consumerFooter)).toEqual([])
    expect(findWordingViolations(DISCLAIMERS.emergency)).toEqual([])
  })

  it.each([
    'Your ECG is normal.',
    'No abnormality was found.',
    'This is a normal ECG.',
    'Our AI diagnosis is stable.',
    'The model is clinically validated.',
    '99.1% accuracy in our study.',
    'You have a healthy heart.',
  ])('rejects %s', (text) => {
    expect(findWordingViolations(text).length).toBeGreaterThan(0)
    expect(() => assertNoDiagnosticClaim(text)).toThrow(WordingError)
  })

  it('requires the disclaimer in consumer copy', () => {
    expect(() =>
      assertHasDisclaimer(DISCLAIMERS.consumerTop, DISCLAIMERS.consumerTop),
    ).not.toThrow()
    expect(() => assertHasDisclaimer('ECG looks fine', DISCLAIMERS.consumerTop)).toThrow(
      WordingError,
    )
  })
})
