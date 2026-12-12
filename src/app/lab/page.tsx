import Link from 'next/link'
import { Icon } from '@/components/icons'
import { RoleWorkspace } from '@/components/role-workspace'
import { can } from '@/lib/policy'
import { getAuthContext } from '@/lib/session'

export default async function LabPage() {
  const ctx = await getAuthContext()

  return (
    <div className="grid gap-8">
      <RoleWorkspace path="/lab" />
      {ctx && can(ctx.role, 'api_key:manage') ? (
        <div className="mx-auto w-full max-w-3xl">
          <Link
            href="/lab/developer"
            className="card flex items-center justify-between gap-3 p-5 transition-colors hover:border-brand/40"
          >
            <span className="grid gap-0.5">
              <span className="font-semibold">Developer settings</span>
              <span className="text-sm text-ink-muted">API keys and webhooks for your LIS</span>
            </span>
            <Icon name="arrow-right" className="size-4 shrink-0 text-ink-muted" />
          </Link>
        </div>
      ) : null}
    </div>
  )
}
