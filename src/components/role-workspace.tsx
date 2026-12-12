import type { RoutePath } from '@/lib/routes'
import { requireRoute } from '@/lib/guards'
import { ROLE_LABEL } from '@/lib/roles'
import { Icon } from '@/components/icons'

const COPY: Record<RoutePath, { title: string; body: string; next: string }> = {
  '/clinic': {
    title: 'Clinic workspace',
    body: 'Patient records, ECG uploads, and reports are built in the next tasks.',
    next: 'You will be able to register a patient, upload their ECG, and review the AI-assisted report before it is shared.',
  },
  '/lab': {
    title: 'Lab workspace',
    body: 'Accessioning, bulk upload, and report verification are built in the next tasks.',
    next: 'You will be able to accession incoming studies, upload in bulk, and track which reports are waiting for a cardiologist.',
  },
  '/lab/developer': {
    title: 'Developer settings',
    body: 'API keys and webhooks for this lab.',
    next: 'Create a key, register a webhook, and read the published API document.',
  },
  '/review': {
    title: 'Cardiologist review',
    body: 'The review queue is built in the report tasks. Nothing can be verified without a recorded decision.',
    next: 'You will see the machine reading, the source image, and every stated limitation side by side before you record a decision.',
  },
  '/consumer': {
    title: 'Your reports',
    body: 'Uploading a photo of a printed ECG report is built in the next tasks.',
    next: 'You will be able to upload a report, read the result in plain language, and see exactly what could not be assessed.',
  },
  '/admin': {
    title: 'Administration',
    body: 'Organisations, staff, API keys, and the audit log are built in the next tasks.',
    next: 'You will manage staff and roles, issue API keys, and read the append-only audit log.',
  },
}

export async function RoleWorkspace({ path }: { path: RoutePath }) {
  const ctx = await requireRoute(path)
  const copy = COPY[path]

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <div className="grid gap-3">
        <span className="badge badge-neutral w-fit">{ROLE_LABEL[ctx.role]}</span>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">{copy.title}</h1>
        <p className="max-w-xl text-sm leading-relaxed text-ink-muted">{copy.body}</p>
      </div>

      <section className="card grid gap-4 p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-field bg-brand-soft text-brand">
            <Icon name="clock" className="size-4" />
          </span>
          <div className="grid gap-1">
            <h2 className="font-semibold">This area is being built</h2>
            <p className="max-w-xl text-sm leading-relaxed text-ink-muted">{copy.next}</p>
          </div>
        </div>
        <p className="flex items-start gap-2 border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
          <Icon name="shield" className="mt-0.5 size-4 shrink-0 text-brand" />
          AI-assisted analysis only. No report can be treated as verified until a registered medical
          practitioner records a review decision.
        </p>
      </section>
    </div>
  )
}
