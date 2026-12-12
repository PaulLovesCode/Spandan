import { withOrg } from './scope'

/** Consumer orgs are single-patient tenants, so no extra narrowing is needed. */
export function recentStudies(orgId: string) {
  return withOrg(orgId, (tx) =>
    tx.ecgStudy.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, inputType: true, status: true, failureCode: true, createdAt: true },
    }),
  )
}
