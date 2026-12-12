import type { Metadata, Viewport } from 'next'
import { Inter, Newsreader } from 'next/font/google'
import Link from 'next/link'
import { Brand } from '@/components/brand'
import { Icon } from '@/components/icons'
import './globals.css'

const sans = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans-src',
})

const display = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-display-src',
})

export const metadata: Metadata = {
  title: 'Spandan · AI-assisted ECG analysis',
  description:
    'AI-assisted ECG analysis for labs and clinics in India. Decision support only; every report needs a doctor’s review.',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f2efe7',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${display.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-field focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-ink"
        >
          Skip to content
        </a>

        <header className="sticky top-0 z-40 border-b border-line bg-paper">
          <div className="container-page flex h-16 items-center justify-between gap-4">
            <Brand />
            <div className="flex items-center gap-3 sm:gap-5">
              <span className="hidden text-xs text-ink-muted md:block">
                AI-assisted analysis · not a diagnosis
              </span>
              <Link href="/app" className="btn btn-secondary px-4 py-2">
                Workspace
                <Icon name="arrow-right" className="size-4" />
              </Link>
            </div>
          </div>
        </header>

        <main id="main" className="container-page flex-1 py-10 sm:py-14">
          {children}
        </main>

        <footer className="border-t border-line">
          <div className="container-page grid gap-6 py-8 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="grid gap-2">
              <Brand />
              <p className="max-w-md text-xs leading-relaxed text-ink-muted">
                Decision support only. Every clinical report requires review by a registered medical
                practitioner. Colour is never the only signal.
              </p>
            </div>
            <p className="text-xs text-ink-muted sm:text-right">
              Emergency? Call <span className="font-semibold text-ink">108</span> or go to the
              nearest emergency department.
            </p>
          </div>
        </footer>
      </body>
    </html>
  )
}
