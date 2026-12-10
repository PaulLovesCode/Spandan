import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from './db'
import { withOrg } from './scope'
import { provisionConsumerWorkspace } from './provision'

const userId = randomUUID()
let orgId: string | null = null

describe('consumer provisioning', () => {
  afterAll(async () => {
    if (orgId) await prisma.organisation.delete({ where: { id: orgId } })
    await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  })

  it('gives a new consumer a private org and one patient row', async () => {
    await prisma.user.create({
      data: { id: userId, name: '', email: `provision-${userId}@example.test` },
    })

    await provisionConsumerWorkspace({ id: userId, name: '' })
    await provisionConsumerWorkspace({ id: userId, name: '' })

    const memberships = await prisma.membership.findMany({ where: { userId } })
    expect(memberships).toHaveLength(1)
    expect(memberships[0]?.role).toBe('CONSUMER')

    orgId = memberships[0]?.orgId ?? null
    if (!orgId) throw new Error('membership was not created')

    const org = await prisma.organisation.findUniqueOrThrow({ where: { id: orgId } })
    expect(org.type).toBe('CONSUMER')

    const patients = await withOrg(org.id, (tx) => tx.patient.findMany())
    expect(patients).toHaveLength(1)
    expect(patients[0]?.fullName).toBe('Patient')
  })
})
