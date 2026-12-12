import { Icon } from '@/components/icons'
import { saveRegistration } from '@/lib/review-actions'

/**
 * Shown until the reviewer has a registration number on file. The number is
 * their own credential and is never generated or pre-filled (safety rule 5).
 */
export function RegistrationForm({ next }: { next: string }) {
  return (
    <section className="card grid gap-3 p-5" aria-labelledby="registration-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-field bg-brand-soft text-brand">
          <Icon name="shield" className="size-4" />
        </span>
        <div className="grid gap-1">
          <h2 id="registration-heading" className="font-semibold">
            Add your registration number before you verify
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
            It is printed as the reviewer credential only on reports you verify. It is never
            invented or filled in for you. Without it you can still claim and release a case.
          </p>
        </div>
      </div>
      <form action={saveRegistration} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="next" value={next} />
        <div className="grid gap-1">
          <label htmlFor="registrationNumber" className="text-sm font-medium">
            Medical registration number
          </label>
          <input
            id="registrationNumber"
            name="registrationNumber"
            required
            minLength={3}
            maxLength={40}
            pattern="[A-Za-z0-9][A-Za-z0-9 /.-]{2,39}"
            autoComplete="off"
            className="field max-w-xs"
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Save number
        </button>
      </form>
    </section>
  )
}
