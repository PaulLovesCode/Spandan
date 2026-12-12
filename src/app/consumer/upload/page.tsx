import Link from 'next/link'
import { requireRoute } from '@/lib/guards'
import { activeConsents } from '@/lib/consent-read'
import { Icon } from '@/components/icons'
import { UploadForm } from './upload-form'

export const metadata = { title: 'Upload a report · Spandan' }

const TIPS = [
  'Keep the whole page in frame, including the printed labels',
  'Use even light; avoid a shadow or a bright reflection on the paper',
  'Photograph the paper flat, not at an angle',
]

export default async function UploadPage() {
  const ctx = await requireRoute('/consumer')
  const consents = await activeConsents(ctx.orgId, ctx.user.id)
  const analysis = consents.find((c) => c.purpose === 'ANALYSIS')

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <div className="grid gap-3">
        <Link
          href="/consumer"
          className="w-fit text-sm font-medium text-ink-muted underline decoration-line-strong underline-offset-4 hover:text-brand"
        >
          Back to your reports
        </Link>
        <p className="eyebrow">New report</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Upload a report</h1>
        <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
          AI-assisted analysis only, not a diagnosis. A qualified doctor has not reviewed anything
          you upload here.
        </p>
      </div>

      {analysis ? (
        <>
          <UploadForm />

          <section className="grid gap-3 border-t border-line pt-5">
            <h2 className="text-sm font-semibold">For a readable photo</h2>
            <ul className="grid gap-2">
              {TIPS.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5 text-sm text-ink-muted">
                  <Icon name="check" className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <section className="card grid gap-4 p-6">
          <span className="grid size-10 place-items-center rounded-field bg-brand-soft text-brand">
            <Icon name="shield" className="size-5" />
          </span>
          <div className="grid gap-1">
            <h2 className="font-display text-2xl tracking-[-0.01em]">Consent needed first</h2>
            <p className="max-w-lg text-sm leading-relaxed text-ink-muted">
              Nothing can be processed until you give analysis consent. Read what it covers, then
              decide. Research consent is separate and optional.
            </p>
          </div>
          <Link href="/consumer/consent" className="btn btn-primary w-fit">
            Review analysis consent
            <Icon name="arrow-right" className="size-4" />
          </Link>
        </section>
      )}
    </div>
  )
}
