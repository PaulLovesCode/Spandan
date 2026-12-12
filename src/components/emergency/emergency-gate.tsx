'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/icons'
import { acknowledgeEmergency } from '@/lib/emergency-actions'
import { emergencyCopy } from '@/lib/emergency-copy'

/**
 * Full-screen emergency interstitial. A native modal dialog traps focus and
 * blocks the page behind it; Escape is cancelled and there is no close button.
 * The only way out is the acknowledged action, which writes an audit row and
 * then reloads so the server can decide whether the gate still applies.
 */
export function EmergencyGate({
  studyId,
  reasonCodes,
  ruleVersion,
  locale = 'en',
}: {
  studyId: string
  reasonCodes: string[]
  ruleVersion: string
  locale?: string
}) {
  const copy = emergencyCopy(locale)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    dialogRef.current?.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  async function acknowledge() {
    setPending(true)
    setError(null)
    try {
      const result = await acknowledgeEmergency({ studyId, reasonCodes, ruleVersion })
      if (result.ok) {
        window.location.reload()
        return
      }
      setError('We could not record that you have seen this. Please try again.')
    } catch {
      setError('We could not record that you have seen this. Please try again.')
    }
    setPending(false)
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => event.preventDefault()}
      aria-labelledby="emergency-title"
      aria-describedby="emergency-message"
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-card border-2 border-triage-red bg-surface p-0 text-ink backdrop:bg-ink/60"
    >
      <div className="grid gap-5 p-6 sm:p-8">
        <div className="flex items-center gap-3 text-triage-red">
          <Icon name="alert" className="size-7 shrink-0" />
          <span className="eyebrow text-triage-red">Emergency</span>
        </div>

        <h1 id="emergency-title" className="display text-3xl leading-tight text-triage-red">
          {copy.title}
        </h1>

        <p id="emergency-message" className="text-lg font-semibold leading-relaxed text-ink">
          {copy.message}
        </p>

        <a
          href="tel:108"
          className="btn w-full bg-triage-red text-white hover:bg-[#961c13] focus-visible:outline-triage-red"
        >
          <Icon name="alert" className="size-4" />
          {copy.call}
        </a>

        <button
          type="button"
          onClick={acknowledge}
          disabled={pending}
          className="btn btn-secondary w-full"
        >
          {pending ? 'Recording…' : copy.acknowledge}
        </button>

        {error ? (
          <p role="alert" className="text-sm font-medium text-triage-red">
            {error}
          </p>
        ) : null}
      </div>
    </dialog>
  )
}
