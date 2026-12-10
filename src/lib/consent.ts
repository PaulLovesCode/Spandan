export type ConsentPurpose = 'ANALYSIS' | 'RESEARCH' | 'ABDM_SHARE'

export type ConsentRecord = {
  purpose: ConsentPurpose
  version: string
  grantedAt: Date
  withdrawnAt: Date | null
}

export class ConsentError extends Error {
  constructor(readonly code: 'wrong_purpose' | 'consent_withdrawn' | 'not_yet_granted') {
    super(code)
    this.name = 'ConsentError'
  }
}

export function isConsentActive(consent: ConsentRecord, at: Date = new Date()): boolean {
  if (consent.grantedAt > at) return false
  return consent.withdrawnAt === null || consent.withdrawnAt > at
}

/**
 * Gate for anything that processes a study. A study row already holds a
 * non-null consentId; this catches withdrawal after the fact.
 */
export function assertAnalysable(consent: ConsentRecord, at: Date = new Date()): void {
  if (consent.purpose !== 'ANALYSIS') throw new ConsentError('wrong_purpose')
  if (consent.grantedAt > at) throw new ConsentError('not_yet_granted')
  if (!isConsentActive(consent, at)) throw new ConsentError('consent_withdrawn')
}

export const CURRENT_CONSENT_VERSION = 'v1.0'
