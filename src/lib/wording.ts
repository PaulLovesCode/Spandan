/**
 * Single wording policy (docs/COMPLIANCE.md §2, docs/ARCHITECTURE.md §6).
 * Consumer-facing copy is scanned before it ships; the disclaimer itself is
 * allowed to say "not a diagnosis", so patterns match verdict forms only.
 */
const FORBIDDEN: readonly { pattern: RegExp; why: string }[] = [
  { pattern: /\bnormal ecg\b/i, why: 'green is "no urgent finding", never "normal"' },
  { pattern: /\byour (ecg|heart) is (normal|healthy|fine)\b/i, why: 'no verdicts' },
  { pattern: /\bhealthy heart\b/i, why: 'no verdicts' },
  { pattern: /\bno abnormality\b/i, why: 'no verdicts' },
  {
    pattern: /(?<!not a )\bdiagnosis\b/i,
    why: 'AI-assisted analysis only; the disclaimer may say "not a diagnosis"',
  },
  { pattern: /(?<!not )\bdiagnosed\b/i, why: 'no diagnosis' },
  { pattern: /\bdetect(s|ed)?\b/i, why: 'no detection claim' },
  { pattern: /\baccura(te|cy)\b/i, why: 'no accuracy claim before an Indian validation study' },
  { pattern: /\b(detected|diagnosed with) disease\b/i, why: 'no diagnosis' },
  { pattern: /\bai diagnosis\b/i, why: 'AI-assisted analysis only' },
  { pattern: /(?<!not )\bclinically validated\b/i, why: 'no validation claim exists for India' },
  {
    pattern: /\b\d{1,3}(\.\d+)?\s?% (accuracy|sensitivity|specificity)\b/i,
    why: 'no accuracy numbers',
  },
]

export class WordingError extends Error {
  constructor(readonly matches: string[]) {
    super(`Forbidden wording: ${matches.join('; ')}`)
    this.name = 'WordingError'
  }
}

export function findWordingViolations(text: string): string[] {
  return FORBIDDEN.filter(({ pattern }) => pattern.test(text)).map(({ why }) => why)
}

export function assertNoDiagnosticClaim(text: string): void {
  const matches = findWordingViolations(text)
  if (matches.length > 0) throw new WordingError(matches)
}

/** Consumer copy must carry the disclaimer, not merely avoid banned words. */
export function assertHasDisclaimer(text: string, disclaimer: string): void {
  if (!text.includes(disclaimer)) throw new WordingError(['missing required disclaimer'])
}
