import { withOrg } from './scope'

export async function activeConsents(orgId: string, userId: string) {
  return withOrg(orgId, (tx) =>
    tx.consent.findMany({
      where: { orgId, subjectUserId: userId, withdrawnAt: null },
      orderBy: { grantedAt: 'desc' },
    }),
  )
}
