import { DISCLAIMERS } from '@/lib/disclaimers'
import type { ProvenanceRecord } from '@/lib/report/provenance'

function formatIssued(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

/**
 * Public /v/[token] page (docs/REPORT_SPEC.md §5). It must show provenance and
 * nothing clinical: no patient name, no findings, no measurements.
 */
export function ProvenanceView({ record }: { record: ProvenanceRecord }) {
  const verified = record.status === 'verified'
  return (
    <div className="mx-auto w-full max-w-2xl">
      <article className="card grid gap-5 p-6 sm:p-8">
        <div className="grid gap-1">
          <p className="eyebrow">Report verification</p>
          <h1 className="display text-2xl leading-tight text-ink sm:text-3xl">
            Report {record.reportId}
          </h1>
          <p className="text-sm text-ink-muted">Issued {formatIssued(record.issuedAt)}</p>
        </div>

        <div
          className={`rounded-card border-l-4 p-4 ${
            verified
              ? 'border-triage-green bg-surface-muted'
              : 'border-triage-amber bg-surface-muted'
          }`}
        >
          <p className="text-sm font-bold uppercase tracking-wide text-ink">
            {verified ? 'Reviewed' : 'Not reviewed'}
          </p>
          {verified ? (
            <p className="mt-1 text-sm leading-relaxed text-ink">
              Reviewed by {record.reviewerName}, Registration {record.reviewerRegNo}.
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-ink">{DISCLAIMERS.unverifiedLabel}</p>
          )}
        </div>

        <section className="grid gap-1">
          <h2 className="eyebrow">Report fingerprint (SHA-256)</h2>
          <p className="break-all font-mono text-xs leading-relaxed text-ink-muted">
            {record.payloadHash}
          </p>
        </section>

        <p className="border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
          This page confirms who issued the report and whether a doctor reviewed it. It does not
          show any clinical content. A report without a valid verification link cannot be checked
          here.
        </p>
      </article>
    </div>
  )
}
