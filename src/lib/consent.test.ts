import { describe, expect, it } from 'vitest'
import { assertAnalysable, ConsentError, isConsentActive, type ConsentRecord } from './consent'

const base: ConsentRecord = {
  purpose: 'ANALYSIS',
  version: 'v1.0',
  grantedAt: new Date('2026-12-01T00:00:00Z'),
  withdrawnAt: null,
}

describe('consent', () => {
  it('accepts an active analysis consent', () => {
    expect(isConsentActive(base)).toBe(true)
    expect(() => assertAnalysable(base)).not.toThrow()
  })

  it('rejects a consent that has not been granted yet', () => {
    const future = { ...base, grantedAt: new Date('2027-01-01T00:00:00Z') }
    expect(isConsentActive(future)).toBe(false)
    expect(() => assertAnalysable(future)).toThrow(ConsentError)
  })

  it('rejects withdrawn consent', () => {
    const withdrawn = { ...base, withdrawnAt: new Date('2026-12-05T00:00:00Z') }
    expect(isConsentActive(withdrawn)).toBe(false)
    expect(() => assertAnalysable(withdrawn)).toThrowError('consent_withdrawn')
  })

  it('rejects consent given for another purpose', () => {
    const research = { ...base, purpose: 'RESEARCH' as const }
    expect(() => assertAnalysable(research)).toThrowError('wrong_purpose')
  })
})
