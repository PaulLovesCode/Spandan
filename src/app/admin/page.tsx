import { requireRoute } from '@/lib/guards'
import { QUALITY_DEAD_QUEUE, QUALITY_QUEUE, queue } from '@/lib/queue'
import { Icon } from '@/components/icons'

export const metadata = { title: 'Administration · Spandan' }

/**
 * T-008: dead-letter jobs must be visible to an administrator. Counts only —
 * the queue payload holds study and org ids, never patient data.
 */
export default async function AdminPage() {
  await requireRoute('/admin')

  const boss = await queue()
  const [quality] = await boss.getQueueStats(QUALITY_QUEUE)
  const [dead] = await boss.getQueueStats(QUALITY_DEAD_QUEUE)

  const deadCount = dead?.totalCount ?? 0

  const metrics = [
    { label: 'Waiting', hint: 'Queued, not started', value: quality?.queuedCount ?? 0 },
    { label: 'Running', hint: 'Being processed now', value: quality?.activeCount ?? 0 },
    {
      label: 'Retrying',
      hint: 'Failed, waiting for the next attempt',
      value: quality?.failedCount ?? 0,
    },
  ]

  return (
    <div className="mx-auto grid max-w-5xl gap-8">
      <div className="grid gap-2">
        <p className="eyebrow">Administrator</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Administration</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          Organisations, staff, API keys, and the full audit log are built in later tasks. The job
          queue is shown here so a dead-lettered study is never silent.
        </p>
      </div>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Processing queue</h2>
          <span className="text-xs text-ink-muted">Quality stage · live counts</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {metrics.map((metric) => (
            <article key={metric.label} className="card grid gap-3 p-5">
              <p className="eyebrow">{metric.label}</p>
              <p className="font-display text-4xl leading-none tabular-nums">{metric.value}</p>
              <p className="text-xs text-ink-muted">{metric.hint}</p>
            </article>
          ))}
        </div>

        <article
          className={`grid gap-3 rounded-card border p-5 sm:grid-cols-[1fr_auto] sm:items-center ${
            deadCount > 0 ? 'border-triage-amber/40 bg-surface' : 'border-line bg-surface-muted'
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-field ${
                deadCount > 0 ? 'bg-triage-amber/10 text-triage-amber' : 'bg-surface text-ink-faint'
              }`}
            >
              <Icon name="alert" className="size-4" />
            </span>
            <div className="grid gap-1">
              <h3 className="font-semibold">Dead-lettered jobs</h3>
              <p className="max-w-xl text-xs leading-relaxed text-ink-muted">
                A dead-lettered job is retried no further. Re-drive it only after the cause is
                fixed.
              </p>
            </div>
          </div>
          <p className="font-display text-4xl leading-none tabular-nums sm:text-right">
            {deadCount}
          </p>
        </article>
      </section>
    </div>
  )
}
