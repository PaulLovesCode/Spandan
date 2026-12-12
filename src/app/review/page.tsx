import Link from 'next/link'
import { Icon } from '@/components/icons'
import { RegistrationForm } from '@/components/review/registration-form'
import { TRIAGE_META } from '@/components/report/renderers'
import { requireRoute } from '@/lib/guards'
import { claimCase } from '@/lib/review-actions'
import { reviewQueue, reviewerProfile } from '@/lib/review'

export const metadata = { title: 'Review queue · Spandan' }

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

export default async function ReviewQueuePage() {
  const ctx = await requireRoute('/review')
  const [queue, profile] = await Promise.all([
    reviewQueue(ctx.orgId, ctx.user.id),
    reviewerProfile(ctx.orgId, ctx.user.id),
  ])
  const urgent = queue.filter((item) => item.triage === 'red').length

  return (
    <div className="mx-auto grid max-w-4xl gap-8">
      <div className="grid gap-2">
        <p className="eyebrow">Cardiologist workspace</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Review queue</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          Most urgent first. AI-assisted analysis is a draft for you to verify, override, or reject
          — never a diagnosis. A case leaves the queue only when you record a decision.
        </p>
      </div>

      {profile && !profile.registration ? <RegistrationForm next="/review" /> : null}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-6 py-4">
          <h2 className="font-semibold">Waiting for review</h2>
          <span className="text-xs text-ink-muted" aria-live="polite">
            {queue.length === 0
              ? 'No cases'
              : `${queue.length} ${queue.length === 1 ? 'case' : 'cases'}${urgent > 0 ? ` · ${urgent} urgent` : ''}`}
          </span>
        </div>

        {queue.length === 0 ? (
          <div className="grid justify-items-start gap-3 px-6 py-10">
            <span className="grid size-10 place-items-center rounded-field bg-surface-muted text-ink-muted">
              <Icon name="check" className="size-5" />
            </span>
            <div className="grid gap-1">
              <h3 className="font-semibold">Nothing waits for review</h3>
              <p className="max-w-md text-sm text-ink-muted">
                A study appears here after its analysis run is stored. Rejected or verified cases do
                not come back unless they are re-analysed.
              </p>
            </div>
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {queue.map((item) => {
              const meta = TRIAGE_META[item.triage]
              return (
                <li key={item.runId} className={`grid gap-3 border-l-4 px-6 py-5 ${meta.rule}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid gap-1">
                      <p className={`flex items-center gap-2 text-sm font-bold ${meta.tone}`}>
                        <Icon name={meta.icon} className="size-4 shrink-0" />
                        {meta.label}
                      </p>
                      <p className="text-sm font-semibold">
                        {item.patientName}
                        <span className="font-normal text-ink-muted">
                          {' · '}Ref <span className="font-mono">{item.patientRef}</span>
                          {item.ageYears !== null ? ` · ${item.ageYears} y` : ''}
                          {' · '}
                          {SEX_LABEL[item.sex] ?? 'sex not recorded'}
                        </span>
                      </p>
                    </div>
                    <p className="text-xs text-ink-muted">
                      <time dateTime={item.createdAt.toISOString()}>
                        {formatDate(item.createdAt)}
                      </time>
                    </p>
                  </div>

                  <p className="text-sm leading-relaxed text-ink-muted">
                    {item.coverage === 'cannot_assess'
                      ? 'The input could not be assessed. Review for a retake or reject.'
                      : `${item.findingCount} ${item.findingCount === 1 ? 'finding' : 'findings'}${
                          item.redCount > 0 ? `, ${item.redCount} urgent` : ''
                        } · ${item.confidence === null ? 'no confidence' : `${Math.round(item.confidence * 100)}% confidence`}`}{' '}
                    · AI-generated, not reviewed by a doctor.
                  </p>

                  <div>
                    {item.claim ? (
                      item.claim.mine ? (
                        <Link href={`/review/${item.runId}`} className="btn btn-primary">
                          Continue review
                          <Icon name="arrow-right" className="size-4" />
                        </Link>
                      ) : (
                        <p className="badge badge-neutral">
                          <Icon name="clock" className="size-3.5 shrink-0" />
                          Claimed by {item.claim.reviewerName}
                        </p>
                      )
                    ) : (
                      <form action={claimCase}>
                        <input type="hidden" name="runId" value={item.runId} />
                        <button type="submit" className="btn btn-primary">
                          Claim and review
                          <Icon name="arrow-right" className="size-4" />
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </section>
    </div>
  )
}
