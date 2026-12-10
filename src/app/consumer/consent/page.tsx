import Link from 'next/link'
import { requireRoute } from '@/lib/guards'
import { CONSENT_TEXT } from '@/lib/consent-text'
import { activeConsents } from '@/lib/consent-read'
import { grantConsent, withdrawConsent } from '@/lib/consent-actions'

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
    <div className="mx-auto grid max-w-2xl gap-8">
      <div className="grid gap-2">
        <Link href="/consumer" className="text-sm text-ink-muted underline">
          Back to your reports
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Consent</h1>
        <p className="text-sm text-ink-muted">
          Version {CONSENT_TEXT.version}. Two separate choices; one is not required for the other.
        </p>
      </div>

      {errorMessage ? (
        <p role="alert" className="rounded border border-triage-red/40 bg-surface p-3 text-sm">
          {errorMessage}
        </p>
      ) : null}

      <section className="grid gap-3 rounded-card border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">{CONSENT_TEXT.analysis.title}</h2>
        <ul className="grid list-disc gap-1 pl-5 text-sm text-ink-muted">
          {CONSENT_TEXT.analysis.body.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {analysis ? (
          <div className="grid gap-3 border-t border-line pt-3">
            <p className="text-sm">
              Granted on{' '}
              <time dateTime={analysis.grantedAt.toISOString()}>
                {analysis.grantedAt.toLocaleDateString('en-IN')}
              </time>
              .
            </p>
            <form action={withdrawConsent}>
              <input type="hidden" name="consentId" value={analysis.id} />
              <button
                type="submit"
                className="rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
              >
                Withdraw analysis consent
              </button>
            </form>
          </div>
        ) : (
          <form action={grantConsent} className="grid gap-3 border-t border-line pt-3">
            <input type="hidden" name="purpose" value="ANALYSIS" />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="agree" className="mt-1" />
              <span>I agree to the analysis consent above.</span>
            </label>
            <button
              type="submit"
              className="w-fit rounded bg-ink px-4 py-2 text-sm font-medium text-white"
            >
              Give analysis consent
            </button>
          </form>
        )}
      </section>

      <section className="grid gap-3 rounded-card border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">{CONSENT_TEXT.research.title}</h2>
        <ul className="grid list-disc gap-1 pl-5 text-sm text-ink-muted">
          {CONSENT_TEXT.research.body.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {research ? (
          <div className="grid gap-3 border-t border-line pt-3">
            <p className="text-sm">
              Granted on{' '}
              <time dateTime={research.grantedAt.toISOString()}>
                {research.grantedAt.toLocaleDateString('en-IN')}
              </time>
              .
            </p>
            <form action={withdrawConsent}>
              <input type="hidden" name="consentId" value={research.id} />
              <button
                type="submit"
                className="rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
              >
                Withdraw research consent
              </button>
            </form>
          </div>
        ) : (
          <form action={grantConsent} className="grid gap-3 border-t border-line pt-3">
            <input type="hidden" name="purpose" value="RESEARCH" />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="agree" className="mt-1" />
              <span>I agree to the research participation above.</span>
            </label>
            <button
              type="submit"
              className="w-fit rounded bg-ink px-4 py-2 text-sm font-medium text-white"
            >
              Join research
            </button>
          </form>
        )}
      </section>
    </div>
  )
}
