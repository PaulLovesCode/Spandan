import type { RoutePath } from '@/lib/routes'
import { requireRoute } from '@/lib/guards'
import { ROLE_LABEL } from '@/lib/roles'

const COPY: Record<RoutePath, { title: string; body: string }> = {
  '/clinic': {
    title: 'Clinic workspace',
    body: 'Patient records, ECG uploads, and reports are built in the next tasks.',
  },
  '/lab': {
    title: 'Lab workspace',
    body: 'Accessioning, bulk upload, and report verification are built in the next tasks.',
  },
  '/review': {
    title: 'Cardiologist review',
    body: 'The review queue is built in the report tasks. Nothing can be verified without a recorded decision.',
  },
  '/consumer': {
    title: 'Your reports',
    body: 'Uploading a photo of a printed ECG report is built in the next tasks.',
  },
  '/admin': {
    title: 'Administration',
    body: 'Organisations, staff, API keys, and the audit log are built in the next tasks.',
  },
}

export async function RoleWorkspace({ path }: { path: RoutePath }) {
  const ctx = await requireRoute(path)
  const copy = COPY[path]

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-xs font-medium text-ink-muted">{ROLE_LABEL[ctx.role]}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{copy.title}</h1>
        <p className="max-w-2xl text-ink-muted">{copy.body}</p>
      </div>
      <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
        AI-assisted analysis only. No report can be treated as verified until a registered medical
        practitioner records a review decision.
      </p>
    </div>
  )
}
