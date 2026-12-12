import { Icon } from '@/components/icons'
import { cancelPatientDeletion, requestPatientDeletion } from '@/lib/deletion-actions'
import type { DeletionRequestView } from '@/lib/deletion'

const NOTICE: Record<string, string> = {
  'deletion-requested':
    'Deletion request recorded. Nothing is removed for 30 days, and you can cancel until then.',
  'deletion-cancelled': 'Deletion request cancelled. Nothing was removed.',
}

const ERROR: Record<string, string> = {
  invalid: 'Tick the confirmation box to request deletion.',
  already_requested: 'A deletion request is already pending for this record.',
  not_found: 'That deletion request is no longer available.',
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function receiptLine(request: DeletionRequestView): string {
  const receipt = request.receipt
  if (!receipt) return ''
  const parts = [
    `${receipt.studies} studies`,
    `${receipt.files} files`,
    `${receipt.reports} reports`,
    `${receipt.consents} consents`,
  ]
  return `${parts.join(', ')} deleted.`
}

/**
 * T-022: the data principal's two rights — a copy of everything held, and
 * erasure after a 30-day grace period. Both surfaces (clinic, consumer) use
 * this card so the copy cannot drift.
 */
export function DataRights({
  patientId,
  returnTo,
  requests,
  hasReports,
  audience,
  notice,
  error,
}: {
  patientId: string
  returnTo: string
  requests: DeletionRequestView[]
  hasReports: boolean
  audience: 'consumer' | 'clinic'
  notice?: string | null
  error?: string | null
}) {
  const pending = requests.find((request) => request.status === 'PENDING') ?? null
  const completed = requests.find((request) => request.status === 'COMPLETED') ?? null
  const lastCancelled = requests.find((request) => request.status === 'CANCELLED') ?? null
  const label = audience === 'consumer' ? 'my' : "this patient's"

  return (
    <section className="card grid gap-5 p-6" aria-labelledby="data-rights-heading">
      <div className="grid gap-1">
        <h2 id="data-rights-heading" className="font-semibold">
          {audience === 'consumer' ? 'Your data' : 'Data requests'}
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          Download a copy of everything we hold, or ask us to erase it. Erasure starts a 30-day
          grace period so a mistake can be cancelled.
        </p>
      </div>

      {notice && NOTICE[notice] ? (
        <p
          role="status"
          className="rounded-field border border-brand/20 bg-brand-soft px-4 py-3 text-sm text-brand"
        >
          {NOTICE[notice]}
        </p>
      ) : null}
      {error && ERROR[error] ? (
        <p
          role="alert"
          className="rounded-field border border-triage-red/30 bg-triage-red/5 px-4 py-3 text-sm text-triage-red"
        >
          {ERROR[error]}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <a href={`/api/patients/${patientId}/export`} className="btn btn-quiet">
          <Icon name="file" className="size-4" />
          Download data (JSON)
        </a>
        {hasReports ? (
          <a href={`/api/patients/${patientId}/export/reports`} className="btn btn-quiet">
            <Icon name="file" className="size-4" />
            Download reports (PDF)
          </a>
        ) : null}
      </div>

      {pending ? (
        <div className="grid gap-3 rounded-card border border-triage-amber/40 bg-surface p-4">
          <div className="grid gap-1">
            <p className="text-sm font-semibold">
              Deletion scheduled for {formatDate(pending.executeAfter)}
            </p>
            <p className="text-xs leading-relaxed text-ink-muted">
              Until then, nothing is removed. After that date, {label} studies, files, analysis
              runs, reports, and consents are deleted and the stored files are purged. A receipt
              listing what was deleted is kept with the request.
            </p>
          </div>
          <form action={cancelPatientDeletion} className="w-fit">
            <input type="hidden" name="requestId" value={pending.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button type="submit" className="btn btn-quiet">
              Cancel deletion request
            </button>
          </form>
        </div>
      ) : completed ? (
        <p className="rounded-card border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">
          Erasure completed on {formatDate(completed.completedAt ?? completed.executeAfter)}.{' '}
          {receiptLine(completed)}
        </p>
      ) : (
        <form action={requestPatientDeletion} className="grid gap-3 border-t border-line pt-4">
          <input type="hidden" name="patientId" value={patientId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <label className="flex items-start gap-2 text-sm leading-relaxed">
            <input type="checkbox" name="confirm" required className="mt-0.5" />
            <span>
              I understand that after 30 days, {label} studies and reports are permanently deleted.
            </span>
          </label>
          <button type="submit" className="btn btn-quiet w-fit">
            Request deletion
          </button>
        </form>
      )}

      {lastCancelled ? (
        <p className="text-xs text-ink-muted">
          A request made on {formatDate(lastCancelled.requestedAt)} was cancelled before deletion.
        </p>
      ) : null}
    </section>
  )
}
