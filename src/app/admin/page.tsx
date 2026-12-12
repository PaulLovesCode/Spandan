import { requireRoute } from '@/lib/guards'
import { QUALITY_DEAD_QUEUE, QUALITY_QUEUE, queue } from '@/lib/queue'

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

  const rows = [
    { label: 'Quality jobs waiting', value: quality?.queuedCount ?? 0 },
    { label: 'Quality jobs running', value: quality?.activeCount ?? 0 },
    { label: 'Quality jobs failed, waiting for retry', value: quality?.failedCount ?? 0 },
    { label: 'Dead-lettered jobs', value: dead?.totalCount ?? 0 },
  ]

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-xs font-medium text-ink-muted">Administrator</p>
        <h1 className="text-2xl font-semibold tracking-tight">Administration</h1>
        <p className="max-w-2xl text-sm text-ink-muted">
          Organisations, staff, API keys, and the full audit log are built in later tasks. The job
          queue is shown here so a dead-lettered study is never silent.
        </p>
      </div>

      <section className="grid gap-3 rounded-card border border-line bg-surface p-5">
        <h2 className="font-semibold">Processing queue</h2>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-ink-muted">{row.label}</dt>
              <dd className="font-medium tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-ink-muted">
          A dead-lettered job is retried no further. Re-drive it only after the cause is fixed.
        </p>
      </section>
    </div>
  )
}
