import Link from 'next/link'
import { requireRoute } from '@/lib/guards'
import { CONSENT_TEXT } from '@/lib/consent-text'
import { activeConsents } from '@/lib/consent-read'
import { grantConsent, withdrawConsent } from '@/lib/consent-actions'
import { Icon } from '@/components/icons'

const ERRORS: Record<string, string> = {
  required: 'Tick the consent box to continue.',
  invalid: 'That request was not valid. Nothing was changed.',
  not_found: 'That consent could not be found. Nothing was changed.',
}

export const metadata = { title: 'Consent · Spandan' }

export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const ctx = await requireRoute('/consumer')
  const consents = await activeConsents(ctx.orgId, ctx.user.id)
  const { error } = await searchParams
  const errorMessage = error ? (ERRORS[error] ?? ERRORS.invalid) : null

  const analysis = consents.find((c) => c.purpose === 'ANALYSIS')
  const research = consents.find((c) => c.purpose === 'RESEARCH')

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <div className="grid gap-3">
        <Link
          href="/consumer"
          className="w-fit text-sm font-medium text-ink-muted underline decoration-line-strong underline-offset-4 hover:text-brand"
        >
          Back to your reports
        </Link>
        <p className="eyebrow">Your choices</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Consent</h1>
        <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
          Version {CONSENT_TEXT.version}. Two separate choices; one is not required for the other.
          You can withdraw either at any time.
        </p>
      </div>

      {errorMessage ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-field border border-triage-red/30 bg-triage-red/5 p-3 text-sm text-triage-red"
        >
          <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
          {errorMessage}
        </p>
      ) : null}

      <section className="card grid gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <p className="eyebrow">Choice 1</p>
            <h2 className="font-display text-2xl tracking-[-0.01em]">
              {CONSENT_TEXT.analysis.title}
            </h2>
          </div>
          <span className={`badge ${analysis ? 'badge-brand' : 'badge-neutral'}`}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {analysis ? 'Active' : 'Not given'}
          </span>
        </div>

        <ul className="grid list-disc gap-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
          {CONSENT_TEXT.analysis.body.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>

        {analysis ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-sm">
              Granted on{' '}
              <time dateTime={analysis.grantedAt.toISOString()}>
                {analysis.grantedAt.toLocaleDateString('en-IN')}
              </time>
              .
            </p>
            <form action={withdrawConsent}>
              <input type="hidden" name="consentId" value={analysis.id} />
              <button type="submit" className="btn btn-secondary">
                Withdraw analysis consent
              </button>
            </form>
          </div>
        ) : (
          <form action={grantConsent} className="grid gap-3 border-t border-line pt-4">
            <input type="hidden" name="purpose" value="ANALYSIS" />
            <label className="flex items-start gap-3 rounded-field border border-line bg-surface-muted p-3 text-sm">
              <input type="checkbox" name="agree" className="mt-0.5 size-4 accent-brand" />
              <span>I agree to the analysis consent above.</span>
            </label>
            <button type="submit" className="btn btn-primary w-fit">
              Give analysis consent
              <Icon name="arrow-right" className="size-4" />
            </button>
          </form>
        )}
      </section>

      <section className="card grid gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <p className="eyebrow">Choice 2 · optional</p>
            <h2 className="font-display text-2xl tracking-[-0.01em]">
              {CONSENT_TEXT.research.title}
            </h2>
          </div>
          <span className={`badge ${research ? 'badge-brand' : 'badge-neutral'}`}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {research ? 'Active' : 'Not given'}
          </span>
        </div>

        <ul className="grid list-disc gap-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
          {CONSENT_TEXT.research.body.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>

        {research ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-sm">
              Granted on{' '}
              <time dateTime={research.grantedAt.toISOString()}>
                {research.grantedAt.toLocaleDateString('en-IN')}
              </time>
              .
            </p>
            <form action={withdrawConsent}>
              <input type="hidden" name="consentId" value={research.id} />
              <button type="submit" className="btn btn-secondary">
                Withdraw research consent
              </button>
            </form>
          </div>
        ) : (
          <form action={grantConsent} className="grid gap-3 border-t border-line pt-4">
            <input type="hidden" name="purpose" value="RESEARCH" />
            <label className="flex items-start gap-3 rounded-field border border-line bg-surface-muted p-3 text-sm">
              <input type="checkbox" name="agree" className="mt-0.5 size-4 accent-brand" />
              <span>I agree to the research participation above.</span>
            </label>
            <button type="submit" className="btn btn-secondary w-fit">
              Join research
            </button>
          </form>
        )}
      </section>

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
        Withdrawing consent stops new processing. It does not delete reports you already have.
        AI-assisted analysis only, not a diagnosis.
      </p>
    </div>
  )
}
