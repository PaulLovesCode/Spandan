import Link from 'next/link'
import { requireRoute } from '@/lib/guards'
import { activeConsents } from '@/lib/consent-read'
import { recentStudies } from '@/lib/study-read'

export const metadata = { title: 'Your reports · Spandan' }

const STATUS_LABEL: Record<string, string> = {
  UPLOADED: 'Received, waiting for the quality check',
  PROCESSING: 'Quality check in progress',
  QUALITY_CHECKED: 'Quality checked, waiting for analysis',
  ANALYSED: 'Automated analysis ready (not reviewed by a doctor)',
  FAILED: 'Could not be processed',
}

function statusLabel(study: { status: string; failureCode: string | null }): string {
  if (study.status === 'FAILED' && study.failureCode === 'quality_too_low') {
    return 'Quality too low — please retake the photo or scan'
  }
  return STATUS_LABEL[study.status] ?? 'Unknown status'
}

export default async function ConsumerPage() {
  const ctx = await requireRoute('/consumer')
  const [consents, studies] = await Promise.all([
    activeConsents(ctx.orgId, ctx.user.id),
    recentStudies(ctx.orgId),
  ])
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
        <div className="flex flex-wrap gap-2">
          <Link
            href="/consumer/consent"
            className="rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
          >
            {analysis ? 'Manage consent' : 'Review and give consent'}
          </Link>
          {analysis ? (
            <Link
              href="/consumer/upload"
              className="rounded bg-ink px-4 py-2 text-sm font-medium text-white"
            >
              Upload a report
            </Link>
          ) : null}
        </div>
      </section>

      <section className="grid gap-3 rounded-card border border-line bg-surface p-5">
        <h2 className="font-semibold">Reports</h2>
        {studies.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Nothing uploaded yet. Upload a PDF or a clear photo of a printed ECG report.
          </p>
        ) : (
          <ul className="grid gap-2">
            {studies.map((study) => (
              <li
                key={study.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-2 text-sm first:border-t-0 first:pt-0"
              >
                <span>
                  {study.inputType === 'PDF' ? 'PDF report' : 'Photo report'} ·{' '}
                  <time dateTime={study.createdAt.toISOString()}>
                    {study.createdAt.toLocaleDateString('en-IN')}
                  </time>
                </span>
                <span className="text-ink-muted">{statusLabel(study)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
        AI-assisted analysis only, not a diagnosis. A qualified doctor has not reviewed anything
        shown here unless the report says so.
      </p>
    </div>
  )
}
