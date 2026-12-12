'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { LOCALE_COOKIE, LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config'

export function LocaleSwitcher({ currentLocale }: { currentLocale: Locale }) {
  const router = useRouter()
  const t = useTranslations('common')

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    router.refresh()
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="locale-switcher" className="sr-only">
        {t('languageLabel')}
      </label>
      <select
        id="locale-switcher"
        aria-label={t('switchLanguage')}
        value={currentLocale}
        onChange={handleChange}
        className="rounded-field border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        {LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {LOCALE_LABELS[loc]}
          </option>
        ))}
      </select>
    </div>
  )
}
