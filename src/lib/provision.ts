import { prisma } from './db'
import { withOrg } from './scope'

/**
 * Every self-serve consumer gets a private org, so two consumers never share a
 * tenant. Called from the Better Auth user-create hook.
 * shortcut: no name step at sign-up, upgrade when the consumer profile screen exists.
 */
export async function provisionConsumerWorkspace(user: {
  id: string
  name: string
}): Promise<void> {
  const existing = await prisma.membership.findFirst({ where: { userId: user.id } })
  if (existing) return

  const org = await prisma.organisation.create({
    data: { name: 'Personal health space', type: 'CONSUMER' },
  })
  await prisma.membership.create({
    data: { userId: user.id, orgId: org.id, role: 'CONSUMER' },
  })
  await withOrg(org.id, (tx) =>
    tx.patient.create({
      data: {
        orgId: org.id,
        fullName: user.name.trim() || 'Patient',
        createdBy: user.id,
      },
    }),
  )
}
