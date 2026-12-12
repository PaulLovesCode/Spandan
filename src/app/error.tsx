'use client'

import { Icon } from '@/components/icons'

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto grid max-w-xl justify-items-start gap-4 rounded-card border border-line bg-surface p-8">
      <span className="grid size-10 place-items-center rounded-field bg-triage-red/10 text-triage-red">
        <Icon name="alert" className="size-5" />
      </span>
      <div className="grid gap-1.5">
        <h1 className="font-display text-3xl tracking-[-0.02em]">Something went wrong</h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          The page could not be loaded. No information was lost. If this keeps happening, contact
          your administrator.
        </p>
      </div>
      <button type="button" onClick={reset} className="btn btn-secondary">
        Try again
      </button>
    </div>
  )
}
