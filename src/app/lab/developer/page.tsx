import { Icon } from '@/components/icons'
import { ApiKeyForm } from '@/components/lab/api-key-form'
import { listApiKeys } from '@/lib/api/keys'
import { requireRoute } from '@/lib/guards'
import { addWebhook, removeWebhook, revokeKey } from '@/lib/lab-actions'
import { listWebhookEndpoints, WEBHOOK_EVENTS } from '@/lib/webhook'

export const metadata = { title: 'Developer settings · Spandan' }

const SCOPE_LABEL: Record<string, string> = {
  'studies:write': 'Submit studies',
  'studies:read': 'Read status',
}

const EVENT_LABEL: Record<string, string> = {
  'study.quality_checked': 'Quality checked',
  'study.failed': 'Processing failed',
}

function formatDate(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export default async function LabDeveloperPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const ctx = await requireRoute('/lab/developer')
  const [keys, endpoints, query] = await Promise.all([
    listApiKeys(ctx.orgId),
    listWebhookEndpoints(ctx.orgId),
    searchParams,
  ])
  const error =
    query.error === 'webhook'
      ? 'Use an https URL (http is allowed only in development) and pick at least one event.'
      : null

  return (
    <div className="mx-auto grid max-w-5xl gap-8">
      <div className="grid gap-2">
        <p className="eyebrow">Lab integration</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Developer settings</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          Keys and webhooks belong to this lab organisation. A key is shown once, stored only as a
          hash, and stops working the moment you revoke it.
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

      <section className="card grid gap-5 p-6" aria-labelledby="keys-heading">
        <div className="grid gap-1">
          <h2 id="keys-heading" className="font-semibold">
            API keys
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
            Send a key as <code className="font-mono text-xs">Authorization: Bearer spd_…</code>.
            Revoked keys return 401 on the next request.
          </p>
        </div>

        <ApiKeyForm />

        {keys.length === 0 ? (
          <p className="text-sm text-ink-muted">No keys yet. Create one above for your LIS.</p>
        ) : (
          <ul className="divide-y divide-line">
            {keys.map((key) => (
              <li key={key.id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid gap-0.5">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {key.name}
                      {key.revokedAt ? (
                        <span className="badge badge-danger">Revoked</span>
                      ) : (
                        <span className="badge badge-brand">Active</span>
                      )}
                    </p>
                    <p className="font-mono text-xs text-ink-muted">spd_{key.prefix}…</p>
                  </div>
                  {key.revokedAt ? null : (
                    <form action={revokeKey}>
                      <input type="hidden" name="keyId" value={key.id} />
                      <button type="submit" className="btn btn-quiet">
                        Revoke
                      </button>
                    </form>
                  )}
                </div>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
                  <span>{key.scopes.map((scope) => SCOPE_LABEL[scope] ?? scope).join(' · ')}</span>
                  <span>Created {formatDate(key.createdAt)}</span>
                  <span>
                    {key.lastUsedAt ? `Last used ${formatDate(key.lastUsedAt)}` : 'Never used'}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card grid gap-5 p-6" aria-labelledby="webhooks-heading">
        <div className="grid gap-1">
          <h2 id="webhooks-heading" className="font-semibold">
            Webhooks
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
            We POST JSON with an{' '}
            <code className="font-mono text-xs">x-spandan-signature: sha256=…</code> header. The
            signature is HMAC-SHA256 over{' '}
            <code className="font-mono text-xs">&lt;timestamp&gt;.&lt;body&gt;</code>, with the
            timestamp in <code className="font-mono text-xs">x-spandan-timestamp</code>.
          </p>
        </div>

        <form action={addWebhook} className="grid gap-3">
          <div className="grid gap-1">
            <label htmlFor="webhook-url" className="text-sm font-medium">
              Endpoint URL
            </label>
            <input
              id="webhook-url"
              name="url"
              type="url"
              required
              maxLength={2048}
              placeholder="https://lis.example.com/spandan/events"
              className="field"
            />
          </div>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-sm font-medium">Events</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              {WEBHOOK_EVENTS.map((event) => (
                <label key={event} className="flex items-center gap-2">
                  <input type="checkbox" name="events" value={event} defaultChecked />
                  {EVENT_LABEL[event] ?? event}
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="btn btn-primary w-fit">
            Add endpoint
          </button>
        </form>

        {endpoints.length === 0 ? (
          <p className="text-sm text-ink-muted">
            No endpoints yet. Webhooks are sent once per event; a failed delivery is logged, not
            retried.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {endpoints.map((endpoint) => (
              <li key={endpoint.id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-0.5">
                    <p className="break-all text-sm font-semibold">{endpoint.url}</p>
                    <p className="text-xs text-ink-muted">
                      {endpoint.events.map((event) => EVENT_LABEL[event] ?? event).join(' · ')} ·
                      Added {formatDate(endpoint.createdAt)}
                    </p>
                  </div>
                  <form action={removeWebhook}>
                    <input type="hidden" name="endpointId" value={endpoint.id} />
                    <button type="submit" className="btn btn-quiet">
                      Remove
                    </button>
                  </form>
                </div>
                <p className="grid gap-1 text-xs text-ink-muted">
                  <span className="font-medium text-ink">Signing secret</span>
                  <code className="select-all break-all rounded-field bg-surface-muted px-3 py-2 font-mono">
                    {endpoint.secret}
                  </code>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card grid gap-2 p-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon name="file" className="size-4 text-ink-muted" />
          API reference
        </h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          The OpenAPI 3.1 document is published at{' '}
          <a href="/api/v1/openapi" className="link">
            /api/v1/openapi
          </a>
          . Limits per key: 60 submissions and 600 reads a minute. A 429 carries{' '}
          <code className="font-mono text-xs">Retry-After</code>.
        </p>
        <p className="text-xs leading-relaxed text-ink-muted">
          Results are AI-assisted decision support. A report is verified only after a cardiologist
          records a decision; the API never labels a draft as normal.
        </p>
      </section>
    </div>
  )
}
