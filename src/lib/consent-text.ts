import { CURRENT_CONSENT_VERSION } from './consent'

/**
 * Versioned consent copy. Any wording change must bump the version in
 * src/lib/consent.ts so recorded consent rows still point at what was shown.
 */
export const CONSENT_TEXT = {
  version: CURRENT_CONSENT_VERSION,
  analysis: {
    title: 'Analysis consent',
    body: [
      'I agree that Spandan may process the ECG report I upload so that an AI system can explain it and a doctor can review it.',
      'I understand this is AI-assisted analysis, not a diagnosis, and that it may be wrong.',
      'I understand a qualified doctor has not reviewed it unless the report says so.',
      'I understand the report is stored securely and that I can withdraw this consent or ask for deletion at any time.',
    ],
  },
  research: {
    title: 'Research participation (optional)',
    body: [
      'I agree that de-identified data from my reports may be used to improve the system.',
      'This is optional. Refusing does not change my care or the analysis I receive.',
      'I can withdraw this at any time without affecting my reports.',
    ],
  },
} as const

export type ConsentPurposeShown = keyof Pick<typeof CONSENT_TEXT, 'analysis' | 'research'>
