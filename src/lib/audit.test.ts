import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from './db'
import { withOrg } from './scope'
import { writeAudit } from './audit'

const orgId = randomUUID()

function appendAudit(): Promise<void> {
  return withOrg(orgId, (tx) =>
    writeAudit(
      tx,
      { orgId, userId: null },
      {
        action: 'consent.grant',
        targetType: 'consent',
        targetId: randomUUID(),
        meta: { purpose: 'ANALYSIS', version: 'v1.0' },
        userAgent: 'vitest',
      },
    ),
  )
}

describe('audit and consent invariants', () => {
  beforeAll(async () => {
    await prisma.organisation.create({ data: { id: orgId, name: 'Audit', type: 'CLINIC' } })
    await appendAudit()
  })

  afterAll(async () => {
    await prisma.organisation.deleteMany({ where: { id: orgId } })
    await prisma.$disconnect()
  })

  it('stores audit rows with structural metadata only', async () => {
    const row = await withOrg(orgId, (tx) => tx.auditEvent.findFirstOrThrow())
    expect(row.action).toBe('consent.grant')
    expect(row.actorType).toBe('system')

    const searchable = JSON.stringify({ meta: row.meta, ip: row.ip, userAgent: row.userAgent })
    expect(searchable).not.toMatch(/[\w.+-]+@[\w-]+\.\w+/)
    expect(searchable).not.toMatch(/\+?\d[\d\s-]{8,}\d/)
  })

  it('rejects updates and deletes against audit rows', async () => {
    const row = await withOrg(orgId, (tx) => tx.auditEvent.findFirstOrThrow())

    await expect(
      withOrg(orgId, (tx) =>
        tx.auditEvent.update({ where: { id: row.id }, data: { action: 'tampered' } }),
      ),
    ).rejects.toThrow(/append-only/)

    await expect(
      withOrg(orgId, (tx) => tx.auditEvent.delete({ where: { id: row.id } })),
    ).rejects.toThrow(/append-only/)
  })

  it('refuses a study without an active analysis consent for its patient', async () => {
    const { patient, consent } = await withOrg(orgId, async (tx) => {
      const patient = await tx.patient.create({ data: { orgId, fullName: 'Synthetic Guard' } })
      const consent = await tx.consent.create({
        data: {
          orgId,
          patientId: patient.id,
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'test' },
          withdrawnAt: new Date(),
        },
      })
      return { patient, consent }
    })

    await expect(
      withOrg(orgId, (tx) =>
        tx.ecgStudy.create({
          data: { orgId, patientId: patient.id, consentId: consent.id, inputType: 'PDF' },
        }),
      ),
    ).rejects.toThrow(/active analysis consent/)

    const active = await withOrg(orgId, (tx) =>
      tx.consent.create({
        data: {
          orgId,
          patientId: patient.id,
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'test' },
        },
      }),
    )
    const study = await withOrg(orgId, (tx) =>
      tx.ecgStudy.create({
        data: { orgId, patientId: patient.id, consentId: active.id, inputType: 'PDF' },
      }),
    )
    expect(study.status).toBe('UPLOADED')
  })
})
