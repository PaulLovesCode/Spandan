import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from './db'
import { withOrg } from './scope'

const orgA = randomUUID()
const orgB = randomUUID()
const orgs = [orgA, orgB]

describe('row-level security', () => {
  afterAll(async () => {
    await prisma.organisation.deleteMany({ where: { id: { in: orgs } } })
    await prisma.$disconnect()
  })

  it('hides another org’s patient and fails closed without a scope', async () => {
    await prisma.organisation.create({ data: { id: orgA, name: 'A', type: 'CLINIC' } })
    await prisma.organisation.create({ data: { id: orgB, name: 'B', type: 'CLINIC' } })

    const patient = await withOrg(orgA, (tx) =>
      tx.patient.create({ data: { orgId: orgA, fullName: 'Synthetic A' } }),
    )

    await withOrg(orgB, async (tx) => {
      expect(await tx.patient.findMany()).toEqual([])
      expect(await tx.patient.findUnique({ where: { id: patient.id } })).toBeNull()
    })

    // No session variable set: RLS must return nothing, not everything.
    expect(await prisma.patient.findMany({ where: { orgId: orgA } })).toEqual([])

    const seen = await withOrg(orgA, (tx) => tx.patient.findMany())
    expect(seen.map((p) => p.id)).toEqual([patient.id])
  })
})
