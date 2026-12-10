import { redirect } from 'next/navigation'
import { getAuthContext } from '@/lib/session'
import { homeForRole } from '@/lib/routes'

export const dynamic = 'force-dynamic'

export default async function AppHomePage() {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  redirect(homeForRole(ctx.role))
}
