import { Icon } from '@/components/icons'
import { TRIAGE_META } from '@/components/report/renderers'
import type { Finding } from '@/lib/report/payload'
import type { PatientTimeline as PatientTimelineData, TimelineStudy } from '@/lib/patients'
import { studyStatusFor } from '@/lib/study-status'

const SEVERITY: Record<
  Finding['severity'],
  { label: string; badge: string; icon: 'alert' | 'file' }
> = {
  red: { label: 'Urgent', badge: 'badge-danger', icon: 'alert' },
  amber: { label: 'Needs a doctor', badge: 'badge-warn', icon: 'alert' },
  info: { label: 'Information', badge: 'badge-neutral', icon: 'file' },
}

const QUALITY_REASON: Record<string, string> = {
  low_resolution: 'photo too small',
  blank_page: 'page looks blank',
  blurry: 'photo is blurry',
  skewed: 'page is skewed',
  glaring: 'glare on the page',
}

const INPUT_LABEL: Record<string, string> = {
  PDF: 'PDF report',
  IMAGE: 'Photo report',
  WFDB: 'Recorded signal',
  CSV: 'CSV signal',
  XML_SCP: 'SCP-ECG file',
  DICOM: 'DICOM ECG',
}

const REVIEW: Record<string, { label: string; badge: string }> = {
  VERIFY: { label: 'Reviewed and verified', badge: 'badge-brand' },
  OVERRIDE: { label: 'Reviewed with changes', badge: 'badge-warn' },
  REJECT: { label: 'Rejected — retake or reanalyse', badge: 'badge-danger' },
}

function formatDate(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function StudyCard({ study }: { study: TimelineStudy }) {
  const status = studyStatusFor(study)
  const report = study.run?.report ?? null
  const triage = report ? TRIAGE_META[report.triage.level] : null

  return (
    <li className="card grid gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <p className="text-sm font-semibold">{INPUT_LABEL[study.inputType] ?? 'ECG record'}</p>
          <p className="text-xs text-ink-muted">
            <time dateTime={study.createdAt.toISOString()}>{formatDate(study.createdAt)}</time>
            <span aria-hidden="true"> · </span>
            Ref <span className="font-mono">{study.id.slice(0, 8)}</span>
          </p>
        </div>
        <span className={`badge ${status.badge}`}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {status.label}
        </span>
      </div>

      {report && triage ? (
        <section
          aria-label={`Triage: ${triage.label}`}
          className={`grid gap-2 rounded-card border-l-4 bg-surface-muted p-4 ${triage.rule}`}
        >
          <p className={`flex items-center gap-2 text-sm font-bold ${triage.tone}`}>
            <Icon name={triage.icon} className="size-4 shrink-0" />
            {triage.label}
          </p>
          <p className="text-sm leading-relaxed text-ink">{report.triage.nextStep}</p>
          {report.findings.length > 0 ? (
            <ul className="flex flex-wrap gap-2 pt-1">
              {report.findings.map((finding) => {
                const severity = SEVERITY[finding.severity]
                return (
                  <li key={finding.code} className={`badge ${severity.badge}`}>
                    <Icon name={severity.icon} className="size-3.5 shrink-0" />
                    {severity.label}: {finding.label} · {Math.round(finding.confidence * 100)}%
                  </li>
                )
              })}
            </ul>
          ) : null}
          <p className="text-xs leading-relaxed text-ink-muted">
            AI-assisted analysis, not a diagnosis. Coverage:{' '}
            {report.meta.coverage.replace('_', ' ')}.
          </p>
        </section>
      ) : (
        <p className="text-sm text-ink-muted">
          {study.run
            ? 'The analysis run produced no readable report.'
            : study.status === 'FAILED'
              ? 'No analysis. The recording could not be processed.'
              : 'No analysis result yet.'}
        </p>
      )}

      {study.quality ? (
        <div className="grid gap-1 border-t border-line pt-3">
          {study.quality.verdict === 'ok' ? (
            <p className="flex items-center gap-2 text-xs font-medium text-brand">
              <Icon name="check" className="size-3.5 shrink-0" />
              Image quality passed. The reading below still needs a doctor.
            </p>
          ) : study.quality.verdict === 'retake' ? (
            <p className="flex items-center gap-2 text-xs font-medium text-triage-amber">
              <Icon name="alert" className="size-3.5 shrink-0" />
              Retake needed
              {study.quality.reasons.length > 0
                ? `: ${study.quality.reasons
                    .map((reason) => QUALITY_REASON[reason] ?? reason)
                    .join(', ')}`
                : '.'}
            </p>
          ) : (
            <p className="text-xs text-ink-muted">Image quality was not measured.</p>
          )}
        </div>
      ) : null}

      {study.reviews.length > 0 ? (
        <div className="grid gap-2 border-t border-line pt-3">
          <p className="eyebrow">Reviewer decisions</p>
          <ul className="grid gap-2">
            {study.reviews.map((review) => {
              const meta = REVIEW[review.action] ?? {
                label: review.action,
                badge: 'badge-neutral',
              }
              return (
                <li
                  key={`${review.action}-${review.decidedAt.toISOString()}`}
                  className="grid gap-1"
                >
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`badge ${meta.badge}`}>{meta.label}</span>
                    <span className="text-ink-muted">
                      {review.reviewerName} · {formatDate(review.decidedAt)}
                    </span>
                  </p>
                  {review.notes ? <p className="text-xs text-ink-muted">{review.notes}</p> : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </li>
  )
}

/** Pure timeline used by /clinic/patients/[id]; colour is never the only signal. */
export function PatientTimeline({ patient, studies }: PatientTimelineData) {
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Study timeline</h2>
        <span className="text-xs text-ink-muted">
          {studies.length === 0 ? 'No studies' : `${studies.length} most recent`}
        </span>
      </div>

      {studies.length === 0 ? (
        <div className="card grid justify-items-start gap-3 p-6">
          <span className="grid size-10 place-items-center rounded-field bg-surface-muted text-ink-muted">
            <Icon name="clock" className="size-5" />
          </span>
          <div className="grid gap-1">
            <h3 className="font-semibold">No ECG for {patient.fullName} yet</h3>
            <p className="max-w-md text-sm text-ink-muted">
              Upload a report from the consumer flow or send one through the lab API. Every study
              needs an active analysis consent before processing.
            </p>
          </div>
        </div>
      ) : (
        <ol className="grid gap-4">
          {studies.map((study) => (
            <StudyCard key={study.id} study={study} />
          ))}
        </ol>
      )}
    </div>
  )
}
