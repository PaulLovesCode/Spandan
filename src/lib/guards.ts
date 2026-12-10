import { notFound, redirect } from 'next/navigation'
import { getAuthContext, type AuthContext } from './session'
import { canAccessPath, type RoutePath } from './routes'

/**
 * Server guard for role pages. Unauthenticated users go to sign-in; the wrong
 * role gets a 404 rather than a 403 so the page's existence is not confirmed.
 */
export async function requireRoute(path: RoutePath): Promise<AuthContext> {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  if (!canAccessPath(ctx.role, path)) notFound()
  return ctx
}
