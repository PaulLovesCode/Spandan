import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import './globals.css'

export const metadata: Metadata = {
  title: 'Spandan · AI-assisted ECG analysis',
  description:
    'AI-assisted ECG analysis for labs and clinics in India. Decision support only; every report needs a doctor’s review.',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded focus:bg-white focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <span className="text-lg font-semibold tracking-tight">Spandan</span>
            <div className="flex items-center gap-3">
              <span className="hidden text-right text-xs text-ink-muted sm:inline sm:text-sm">
                AI-assisted ECG analysis · not a diagnosis
              </span>
              <Link href="/sign-in" className="rounded border border-line px-3 py-1.5 text-sm">
                Sign in
              </Link>
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-5xl px-4 pb-8 text-xs text-ink-muted">
          Decision support only. Every clinical report requires review by a registered medical
          practitioner.
        </footer>
      </body>
    </html>
  )
}
