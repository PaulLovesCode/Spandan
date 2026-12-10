import Link from 'next/link'
import { requireRoute } from '@/lib/guards'
import { activeConsents } from '@/lib/consent-read'

export const metadata = { title: 'Your reports · Spandan' }

export default async function ConsumerPage() {
  const ctx = await requireRoute('/consumer')
  const consents = await activeConsents(ctx.orgId, ctx.user.id)
  const analysis = consents.find((c) => c.purpose === 'ANALYSIS')

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-xs font-medium text-ink-muted">Patient</p>
        <h1 className="text-2xl font-semibold tracking-tight">Your reports</h1>
      </div>

      <section className="grid gap-3 rounded-card border border-line bg-surface p-5">
        <h2 className="font-semibold">Consent</h2>
        {analysis ? (
          <p className="text-sm text-ink-muted">
            Analysis consent is active. You can withdraw it at any time; reports you already have
            stay readable.
          </p>
        ) : (
          <p className="text-sm text-ink-muted">
            No analysis consent yet. Nothing can be processed until you give it.
          </p>
        )}
        <Link
          href="/consumer/consent"
          className="w-fit rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
        >
          {analysis ? 'Manage consent' : 'Review and give consent'}
        </Link>
      </section>

      <section className="grid gap-2 rounded-card border border-line bg-surface p-5">
        <h2 className="font-semibold">Reports</h2>
        <p className="text-sm text-ink-muted">
          Uploading a photo of a printed ECG report is built in the next task. There is nothing to
          show yet.
        </p>
      </section>

      <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
        AI-assisted analysis only, not a diagnosis. A qualified doctor has not reviewed anything
        shown here unless the report says so.
      </p>
    </div>
  )
}
