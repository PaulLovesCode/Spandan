'use client'

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-card border border-line bg-surface p-6">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-muted">
        The page could not be loaded. No information was lost. If this keeps happening, contact your
        administrator.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
      >
        Try again
      </button>
    </div>
  )
}
