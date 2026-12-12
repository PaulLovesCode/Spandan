import Link from 'next/link'
import { DataRights } from '@/components/data-rights'
import { requireRoute } from '@/lib/guards'
import { activeConsents } from '@/lib/consent-read'
import { deletionRequestsFor } from '@/lib/deletion'
import { ownPatientId, patientReportRuns } from '@/lib/export'
import { recentStudies } from '@/lib/study-read'
import { studyStatusFor } from '@/lib/study-status'
import { Icon } from '@/components/icons'

export const metadata = { title: 'Your reports · Spandan' }

export default async function ConsumerPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>
}) {
  const ctx = await requireRoute('/consumer')
  const [consents, studies, patientId, query] = await Promise.all([
    activeConsents(ctx.orgId, ctx.user.id),
    recentStudies(ctx.orgId),
    ownPatientId(ctx.orgId),
    searchParams,
  ])
  const [requests, reports] = patientId
    ? await Promise.all([
        deletionRequestsFor(ctx.orgId, patientId),
        patientReportRuns(ctx.orgId, patientId),
      ])
    : [[], []]
  const analysis = consents.find((c) => c.purpose === 'ANALYSIS')

  return (
    <div className="mx-auto grid max-w-4xl gap-8">
      <div className="grid gap-2">
        <p className="eyebrow">Patient workspace</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Your reports</h1>
        <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
          Upload a PDF or a clear photo of a printed ECG report. Quality is checked before anything
          is read, and no result replaces a doctor’s review.
        </p>
      </div>

      {analysis ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-brand/20 bg-brand-soft px-5 py-4">
          <div className="flex items-center gap-3">
            <Icon name="shield" className="size-5 shrink-0 text-brand" />
            <div>
              <p className="text-sm font-semibold text-brand">Analysis consent is active</p>
              <p className="text-xs text-brand/80">
                You can withdraw it at any time. Reports you already have stay readable.
              </p>
            </div>
          </div>
          <Link
            href="/consumer/consent"
            className="text-sm font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
          >
            Manage consent
          </Link>
        </div>
      ) : (
        <section className="card grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-field bg-brand-soft text-brand">
              <Icon name="shield" className="size-5" />
            </span>
            <div className="grid gap-1">
              <h2 className="font-semibold">One step before your first upload</h2>
              <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
                Nothing can be processed until you give analysis consent. Read what it covers, then
                decide. Research consent is separate and optional.
              </p>
            </div>
          </div>
          <Link href="/consumer/consent" className="btn btn-primary w-fit">
            Review consent
            <Icon name="arrow-right" className="size-4" />
          </Link>
        </section>
      )}

      {analysis ? (
        <section className="card grid gap-5 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-field bg-brand text-brand-ink">
              <Icon name="upload" className="size-5" />
            </span>
            <div className="grid gap-1">
              <h2 className="font-display text-2xl tracking-[-0.01em]">Upload a report</h2>
              <p className="max-w-md text-sm leading-relaxed text-ink-muted">
                PDF, JPEG, PNG, WebP, or TIFF up to 20 MB. Photos are re-encoded to drop location
                and camera metadata.
              </p>
            </div>
          </div>
          <Link href="/consumer/upload" className="btn btn-primary w-fit">
            Choose a file
            <Icon name="arrow-right" className="size-4" />
          </Link>
        </section>
      ) : null}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-6 py-4">
          <h2 className="font-semibold">Report history</h2>
          <span className="text-xs text-ink-muted">
            {studies.length === 0 ? 'Nothing yet' : `${studies.length} uploaded`}
          </span>
        </div>

        {studies.length === 0 ? (
          <div className="grid justify-items-start gap-3 px-6 py-10">
            <span className="grid size-10 place-items-center rounded-field bg-surface-muted text-ink-muted">
              <Icon name="file" className="size-5" />
            </span>
            <div className="grid gap-1">
              <h3 className="font-semibold">No reports yet</h3>
              <p className="max-w-md text-sm text-ink-muted">
                A clear photo of the printed report is enough. Keep the whole page in frame and
                avoid shadows across the paper.
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {studies.map((study) => {
              const status = studyStatusFor(study)
              return (
                <li
                  key={study.id}
                  className="grid gap-3 px-6 py-4 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-4"
                >
                  <span className="grid size-9 place-items-center rounded-field bg-surface-muted text-ink-muted">
                    <Icon name={study.inputType === 'PDF' ? 'file' : 'camera'} className="size-4" />
                  </span>
                  <div className="grid gap-0.5">
                    <p className="text-sm font-medium" title={study.id}>
                      {study.inputType === 'PDF' ? 'PDF report' : 'Photo report'}
                    </p>
                    <p className="text-xs text-ink-muted">
                      <time dateTime={study.createdAt.toISOString()}>
                        {study.createdAt.toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </time>
                      <span aria-hidden="true"> · </span>
                      Ref <span className="font-mono">{study.id.slice(0, 8)}</span>
                    </p>
                  </div>
                  <span className={`badge ${status.badge} justify-self-start sm:justify-self-end`}>
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                    {status.label}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {patientId ? (
        <DataRights
          patientId={patientId}
          returnTo="/consumer"
          requests={requests}
          hasReports={reports.length > 0}
          audience="consumer"
          notice={query.notice}
          error={query.error}
        />
      ) : null}

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
        AI-assisted analysis only, not a diagnosis. A qualified doctor has not reviewed anything
        shown here unless the report says so. If this is an emergency, call 108.
      </p>
    </div>
  )
}
