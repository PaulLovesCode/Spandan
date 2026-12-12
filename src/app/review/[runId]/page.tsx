import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@/components/icons'
import { RegistrationForm } from '@/components/review/registration-form'
import { ClinicReport, TRIAGE_META } from '@/components/report/renderers'
import { requireRoute } from '@/lib/guards'
import { isVerified } from '@/lib/report/payload'
import { claimCase, releaseCase, reopenCase, submitDecision } from '@/lib/review-actions'
import { reviewCase, reviewerProfile } from '@/lib/review'

export const metadata = { title: 'Review a case · Spandan' }

const ERROR_COPY: Record<string, string> = {
  claimed: 'Another reviewer claimed this case. Refresh to see their name.',
  not_claimed: 'Claim this case before you record a decision.',
  decided: 'This case already has a final decision. Re-analysis opens a new case.',
  missing_registration: 'Add your registration number above before you verify.',
  invalid:
    'Check the fields. A reason of at least 5 characters is required for an override or reject.',
  not_found: 'This case is not available.',
  no_report: 'This run has no readable report, so it cannot be reviewed.',
}

const ACTION_LABEL: Record<string, { label: string; badge: string }> = {
  VERIFY: { label: 'Verified', badge: 'badge-brand' },
  OVERRIDE: { label: 'Overridden', badge: 'badge-warn' },
  REJECT: { label: 'Rejected', badge: 'badge-danger' },
}

const SEX_LABEL: Record<string, string> = {
  FEMALE: 'female',
  MALE: 'male',
  OTHER: 'other',
  UNKNOWN: 'sex not recorded',
}

function formatDate(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function overrideSummary(changes: unknown): string | null {
  if (!changes || typeof changes !== 'object') return null
  const triage = (changes as Record<string, unknown>).triage as
    { before?: unknown; after?: unknown } | undefined
  if (!triage || typeof triage.before !== 'string' || typeof triage.after !== 'string') return null
  return `Triage ${triage.before} → ${triage.after}`
}

export default async function ReviewCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ runId: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const ctx = await requireRoute('/review')
  const { runId } = await params
  const query = await searchParams
  const [review, profile] = await Promise.all([
    reviewCase(ctx.orgId, runId, ctx.user.id),
    reviewerProfile(ctx.orgId, ctx.user.id),
  ])
  if (!review) notFound()

  const error = typeof query.error === 'string' ? ERROR_COPY[query.error] : undefined
  const payload = review.displayPayload
  const triage = TRIAGE_META[payload.triage.level]
  const verified = review.report?.status === 'VERIFIED' && isVerified(payload)
  const latest = review.decisions[0] ?? null
  const rejected =
    !verified && latest?.action === 'REJECT' && latest.decidedAt >= review.createdAt ? latest : null
  const age =
    review.patient.ageYears === null ? 'age not recorded' : `${review.patient.ageYears} years`

  return (
    <div className="mx-auto grid max-w-5xl gap-8">
      <Link href="/review" className="link inline-flex w-fit items-center gap-1 text-sm">
        <span aria-hidden="true">←</span> Review queue
      </Link>

      <div className="grid gap-3">
        <p className="eyebrow">Review case</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">
          {review.patient.fullName}
        </h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
          {review.patient.externalRef ? (
            <span>
              Ref <span className="font-mono">{review.patient.externalRef}</span>
            </span>
          ) : null}
          <span>{age}</span>
          <span>{SEX_LABEL[review.patient.sex] ?? 'sex not recorded'}</span>
          <span>
            Run <span className="font-mono">{review.runId.slice(0, 8)}</span> ·{' '}
            {review.modelVersion}
          </span>
        </p>
        <p className={`inline-flex w-fit items-center gap-2 text-sm font-bold ${triage.tone}`}>
          <Icon name={triage.icon} className="size-4 shrink-0" />
          {triage.label}
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-field border border-triage-red/30 bg-triage-red/5 px-4 py-3 text-sm text-triage-red"
        >
          {error}
        </p>
      ) : null}

      {profile && !profile.registration ? (
        <RegistrationForm next={`/review/${review.runId}`} />
      ) : null}

      {verified && payload.review ? (
        <section
          aria-label="Review outcome"
          className="card grid gap-3 border-l-4 border-brand p-5"
        >
          <p className="flex items-center gap-2 text-sm font-bold text-brand">
            <Icon name="check" className="size-4 shrink-0" />
            Reviewed and verified
          </p>
          <p className="text-sm leading-relaxed text-ink">
            {payload.review.reviewerName} · Reg. {payload.review.reviewerRegNo} ·{' '}
            {payload.review.reviewedAt ? formatDate(new Date(payload.review.reviewedAt)) : ''}
            {payload.review.decision === 'overridden' ? ' · with changes' : ''}
          </p>
          {payload.review.notes ? (
            <p className="text-sm text-ink-muted">{payload.review.notes}</p>
          ) : null}
          <p className="text-xs leading-relaxed text-ink-muted">
            This report now carries the reviewer&apos;s record. The AI reading stays in the audit
            trail.
          </p>
          {ctx.role === 'ADMIN' ? (
            <form action={reopenCase} className="pt-1">
              <input type="hidden" name="runId" value={review.runId} />
              <input type="hidden" name="reportId" value={review.report?.id ?? ''} />
              <button type="submit" className="btn btn-quiet">
                Reopen for review (admin)
              </button>
            </form>
          ) : null}
        </section>
      ) : rejected ? (
        <section
          aria-label="Review outcome"
          className="card grid gap-2 border-l-4 border-triage-red p-5"
        >
          <p className="flex items-center gap-2 text-sm font-bold text-triage-red">
            <Icon name="alert" className="size-4 shrink-0" />
            Rejected by {rejected.reviewerName}
          </p>
          <p className="text-sm leading-relaxed text-ink">{rejected.notes}</p>
          <p className="text-xs leading-relaxed text-ink-muted">
            {formatDate(rejected.decidedAt)} · The AI reading is unchanged. Upload a new recording
            or re-analyse to open a new case.
          </p>
        </section>
      ) : review.claim?.mine && review.report ? (
        <section className="card grid gap-5 p-6" aria-labelledby="decision-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="grid gap-1">
              <h2 id="decision-heading" className="font-semibold">
                Record your review
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
                Verifying puts your name on this report and is final for reviewers. An override
                keeps the AI values in the record. The audit log stores who decided what.
              </p>
            </div>
            <form action={releaseCase}>
              <input type="hidden" name="runId" value={review.runId} />
              <input type="hidden" name="reportId" value={review.report.id} />
              <button type="submit" className="btn btn-quiet">
                Release case
              </button>
            </form>
          </div>

          <form action={submitDecision} className="grid gap-3 rounded-card border border-line p-4">
            <input type="hidden" name="runId" value={review.runId} />
            <input type="hidden" name="action" value="VERIFY" />
            <h3 className="text-sm font-semibold">Verify as reviewed</h3>
            <div className="grid gap-1">
              <label htmlFor="verify-notes" className="text-sm font-medium">
                Note <span className="text-ink-muted">(optional)</span>
              </label>
              <textarea id="verify-notes" name="notes" rows={2} maxLength={500} className="field" />
            </div>
            <div className="grid gap-1">
              <button
                type="submit"
                className="btn btn-primary w-fit"
                disabled={!profile?.registration}
              >
                <Icon name="check" className="size-4" />
                Verify — {profile?.registration ?? 'registration number needed'}
              </button>
              {!profile?.registration ? (
                <p className="text-xs text-ink-muted">
                  Save your registration number above before verifying.
                </p>
              ) : null}
            </div>
          </form>

          <details className="rounded-card border border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              Change the reading (override)
            </summary>
            <form action={submitDecision} className="mt-3 grid gap-3">
              <input type="hidden" name="runId" value={review.runId} />
              <input type="hidden" name="action" value="OVERRIDE" />
              <div className="grid gap-1">
                <label htmlFor="triageLevel" className="text-sm font-medium">
                  Triage level
                </label>
                <select
                  id="triageLevel"
                  name="triageLevel"
                  defaultValue={review.aiPayload.triage.level}
                  className="field max-w-xs"
                >
                  <option value="red">Emergency</option>
                  <option value="amber">Needs a doctor</option>
                  <option value="green">Nothing urgent found</option>
                  <option value="unknown">Cannot assess</option>
                </select>
                {review.aiPayload.meta.coverage === 'cannot_assess' ||
                review.aiPayload.triage.level === 'unknown' ? (
                  <p className="text-xs text-ink-muted">
                    This input could not be assessed, so only &quot;Cannot assess&quot; can be kept.
                  </p>
                ) : null}
              </div>
              <div className="grid gap-1">
                <label htmlFor="nextStep" className="text-sm font-medium">
                  What the patient or clinic should do next
                </label>
                <input
                  id="nextStep"
                  name="nextStep"
                  required
                  minLength={5}
                  maxLength={240}
                  defaultValue={review.aiPayload.triage.nextStep}
                  className="field"
                />
              </div>
              <div className="grid gap-1">
                <label htmlFor="override-notes" className="text-sm font-medium">
                  Reason for the change
                </label>
                <textarea
                  id="override-notes"
                  name="notes"
                  required
                  minLength={5}
                  maxLength={500}
                  rows={2}
                  className="field"
                />
              </div>
              <button type="submit" className="btn btn-secondary w-fit">
                Save override and verify
              </button>
            </form>
          </details>

          <details className="rounded-card border border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">Reject this reading</summary>
            <form action={submitDecision} className="mt-3 grid gap-3">
              <input type="hidden" name="runId" value={review.runId} />
              <input type="hidden" name="action" value="REJECT" />
              <div className="grid gap-1">
                <label htmlFor="reject-notes" className="text-sm font-medium">
                  Reason for rejecting
                </label>
                <textarea
                  id="reject-notes"
                  name="notes"
                  required
                  minLength={5}
                  maxLength={500}
                  rows={2}
                  className="field"
                />
              </div>
              <button type="submit" className="btn btn-secondary w-fit">
                Reject — retake or reanalyse
              </button>
            </form>
          </details>
        </section>
      ) : review.claim ? (
        <p className="card flex items-center gap-2 p-5 text-sm">
          <Icon name="clock" className="size-4 shrink-0 text-ink-muted" />
          Claimed by <strong>{review.claim.reviewerName}</strong>. Only they can decide or release
          this case.
        </p>
      ) : (
        <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="grid gap-1">
            <h2 className="font-semibold">Claim this case to review it</h2>
            <p className="text-sm text-ink-muted">
              Claiming locks the case so two reviewers cannot decide the same reading.
            </p>
          </div>
          <form action={claimCase}>
            <input type="hidden" name="runId" value={review.runId} />
            <button type="submit" className="btn btn-primary">
              Claim case
              <Icon name="arrow-right" className="size-4" />
            </button>
          </form>
        </section>
      )}

      <ClinicReport payload={payload} />

      {review.decisions.length > 0 ? (
        <section className="card grid gap-3 p-6">
          <h2 className="font-semibold">Review history</h2>
          <ol className="grid gap-3">
            {review.decisions.map((decision) => {
              const meta = ACTION_LABEL[decision.action] ?? {
                label: decision.action,
                badge: 'badge-neutral',
              }
              const change = overrideSummary(decision.changes)
              return (
                <li
                  key={`${decision.action}-${decision.decidedAt.toISOString()}`}
                  className="grid gap-1 border-t border-line pt-3 first:border-0 first:pt-0"
                >
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`badge ${meta.badge}`}>{meta.label}</span>
                    <span>{decision.reviewerName}</span>
                    <span className="text-ink-muted">{formatDate(decision.decidedAt)}</span>
                  </p>
                  {change ? <p className="text-xs text-ink-muted">{change}</p> : null}
                  {decision.notes ? (
                    <p className="text-xs leading-relaxed text-ink-muted">{decision.notes}</p>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </section>
      ) : null}
    </div>
  )
}
