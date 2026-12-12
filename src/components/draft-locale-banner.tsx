import { getTranslations } from 'next-intl/server'
import { isDraftLocale, type Locale } from '@/i18n/config'

export async function DraftLocaleBanner({ locale }: { locale: Locale }) {
  if (!isDraftLocale(locale)) return null
  const t = await getTranslations('common')

  return (
    <div
      role="status"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-950"
    >
      {t('draftBanner')}
    </div>
  )
}
