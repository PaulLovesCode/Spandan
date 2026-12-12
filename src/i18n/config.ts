export const LOCALES = ['en', 'hi', 'bn', 'ta', 'te', 'mr'] as const

export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'en'

export const LOCALE_COOKIE = 'NEXT_LOCALE'

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  mr: 'मराठी',
}

/**
 * English and Hindi are clinician-reviewed; other launch locales are marked
 * draft until clinical review is signed off (docs/TASKS.md T-023).
 */
export const DRAFT_LOCALES: ReadonlySet<Locale> = new Set<Locale>(['bn', 'ta', 'te', 'mr'])

export function isValidLocale(value: string | undefined | null): value is Locale {
  return value !== undefined && value !== null && (LOCALES as readonly string[]).includes(value)
}

export function isDraftLocale(locale: Locale): boolean {
  return DRAFT_LOCALES.has(locale)
}
