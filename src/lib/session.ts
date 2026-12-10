import { cache } from 'react'
import { headers } from 'next/headers'
import { prisma } from './db'
import { auth } from './auth'
import { isRole, type Role } from './roles'

/** Server-only. Memoised for the render pass; do not import from client code. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }))

export type AuthContext = {
  user: { id: string; email: string; name: string }
  orgId: string
  role: Role
}

/**
 * Resolves the signed-in user's first org membership.
 * shortcut: one membership per user (the schema allows many), upgrade when a
 * user needs an org switcher (T-024).
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await getSession()
  if (!session) return null

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'asc' },
  })
  if (!membership || !isRole(membership.role)) return null

  return {
    user: { id: session.user.id, email: session.user.email, name: session.user.name },
    orgId: membership.orgId,
    role: membership.role,
  }
})
