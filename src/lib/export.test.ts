import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withOrg } from '@/lib/scope'
import { ownPatientId, patientExport, patientReportRuns } from './export'

const orgA = randomUUID()
const orgB = randomUUID()
const user = randomUUID()
const storageKey = `${randomUUID()}.png`
let patientA = ''

beforeAll(async () => {
  await prisma.organisation.createMany({
    data: [
      { id: orgA, name: 'Synthetic Export Lab', type: 'LAB' },
      { id: orgB, name: 'Synthetic Export Other Lab', type: 'LAB' },
    ],
  })
  await prisma.user.create({
    data: { id: user, name: 'Synthetic Export User', email: `export-${orgA}@example.test` },
  })
  patientA = await withOrg(orgA, async (tx) => {
    const patient = await tx.patient.create({
      data: { orgId: orgA, fullName: 'Synthetic Export Patient', externalRef: 'EXP-1' },
    })
    const consent = await tx.consent.create({
      data: {
        orgId: orgA,
        patientId: patient.id,
        purpose: 'ANALYSIS',
        version: 'v1.0',
        evidence: { source: 'test' },
      },
    })
    const study = await tx.ecgStudy.create({
      data: { orgId: orgA, patientId: patient.id, consentId: consent.id, inputType: 'IMAGE' },
    })
    await tx.ecgFile.create({
      data: {
        orgId: orgA,
        studyId: study.id,
        storageKey,
        mime: 'image/png',
        bytes: 10,
        sha256: 'b'.repeat(64),
      },
    })
    // A consumer consent names the subject, not the patient.
    await tx.consent.create({
      data: {
        orgId: orgA,
        subjectUserId: user,
        purpose: 'ANALYSIS',
        version: 'v1.0',
        evidence: { source: 'test' },
      },
    })
    return patient.id
  })
})

afterAll(async () => {
  await prisma.organisation.deleteMany({ where: { id: { in: [orgA, orgB] } } })
  await prisma.user.deleteMany({ where: { id: user } })
  await prisma.$disconnect()
})

describe('patient export', () => {
  it('returns the full record without internal storage keys', async () => {
    const data = await patientExport(orgA, patientA, {
      subjectUserId: user,
      actorUserId: user,
    })
    expect(data).not.toBeNull()
    if (!data) return

    expect(data.format).toBe('spandan-export/1')
    expect(data.patient).toMatchObject({ id: patientA, fullName: 'Synthetic Export Patient' })
    expect(data.consents).toHaveLength(2)
    expect(data.studies).toHaveLength(1)
    expect(data.studies[0]?.files).toMatchObject([{ mime: 'image/png', bytes: 10 }])
    expect(data.studies[0]?.files[0]?.sha256).toBe('b'.repeat(64))
    expect(data.studies[0]?.runs).toEqual([])
    expect(JSON.stringify(data)).not.toContain(storageKey)

    const audit = await withOrg(orgA, (tx) =>
      tx.auditEvent.findFirst({
        where: { action: 'patient.export', targetId: patientA },
        orderBy: { createdAt: 'desc' },
      }),
    )
    expect(audit).not.toBeNull()
  }, 60_000)

  it('never exports another tenant’s patient', async () => {
    expect(await patientExport(orgB, patientA, { actorUserId: null })).toBeNull()
    expect(await patientExport(orgB, randomUUID(), { actorUserId: null })).toBeNull()
  })

  it('finds the workspace patient and its report runs', async () => {
    expect(await ownPatientId(orgA)).toBe(patientA)
    expect(await patientReportRuns(orgA, patientA)).toEqual([])
  })
})
