import Link from 'next/link'
import { requireRoute } from '@/lib/guards'
import { activeConsents } from '@/lib/consent-read'
import { UploadForm } from './upload-form'

export const metadata = { title: 'Upload a report · Spandan' }

export default async function UploadPage() {
  const ctx = await requireRoute('/consumer')
  const consents = await activeConsents(ctx.orgId, ctx.user.id)
  const analysis = consents.find((c) => c.purpose === 'ANALYSIS')

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div className="grid gap-2">
        <Link href="/consumer" className="text-sm text-ink-muted underline">
          Back to your reports
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Upload a report</h1>
        <p className="text-sm text-ink-muted">
          AI-assisted analysis only, not a diagnosis. A qualified doctor has not reviewed anything
          you upload here.
        </p>
      </div>

      {analysis ? (
        <UploadForm />
      ) : (
        <section className="grid gap-3 rounded-card border border-line bg-surface p-5">
          <h2 className="font-semibold">Consent needed first</h2>
          <p className="text-sm text-ink-muted">
            Nothing can be processed until you give analysis consent. Read what it covers, then
            decide.
          </p>
          <Link
            href="/consumer/consent"
            className="w-fit rounded bg-ink px-4 py-2 text-sm font-medium text-white"
          >
            Review analysis consent
          </Link>
        </section>
      )}
    </div>
  )
}
