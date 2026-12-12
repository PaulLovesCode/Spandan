import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withOrg } from '@/lib/scope'
import {
  DeletionError,
  cancelDeletion,
  deletionRequestsFor,
  purgeDuePatients,
  requestDeletion,
} from './deletion'

const orgA = randomUUID()
const orgB = randomUUID()
const user = randomUUID()

let patientA = ''
let patientB = ''

async function seedPatient(orgId: string): Promise<string> {
  return withOrg(orgId, async (tx) => {
    const patient = await tx.patient.create({
      data: { orgId, fullName: 'Synthetic Purge Patient', externalRef: 'PURGE-1' },
    })
    const consent = await tx.consent.create({
      data: {
        orgId,
        patientId: patient.id,
        purpose: 'ANALYSIS',
        version: 'v1.0',
        evidence: { source: 'test' },
      },
    })
    const study = await tx.ecgStudy.create({
      data: { orgId, patientId: patient.id, consentId: consent.id, inputType: 'IMAGE' },
    })
    await tx.ecgFile.create({
      data: {
        orgId,
        studyId: study.id,
        storageKey: `${randomUUID()}.png`,
        mime: 'image/png',
        bytes: 10,
        sha256: 'a'.repeat(64),
      },
    })
    const run = await tx.analysisRun.create({
      data: { orgId, studyId: study.id, modelVersion: 'stub-0.1.0' },
    })
    const report = await tx.report.create({
      data: {
        orgId,
        studyId: study.id,
        runId: run.id,
        kind: 'CLINIC',
        language: 'en',
        triageLevel: 'GREEN',
      },
    })
    await tx.reviewDecision.create({
      data: {
        orgId,
        studyId: study.id,
        reviewerId: user,
        action: 'REJECT',
        notes: 'synthetic review',
      },
    })
    await tx.reviewAssignment.create({
      data: { orgId, reportId: report.id, reviewerId: user, status: 'COMPLETED' },
    })
    return patient.id
  })
}

beforeAll(async () => {
  await prisma.organisation.createMany({
    data: [
      { id: orgA, name: 'Synthetic Purge Lab', type: 'LAB' },
      { id: orgB, name: 'Synthetic Purge Other Lab', type: 'LAB' },
    ],
  })
  await prisma.user.create({
    data: {
      id: user,
      name: 'Synthetic Purge Reviewer',
      email: `purge-${orgA}@example.test`,
      registrationNumber: 'KA-00000',
    },
  })
  patientA = await seedPatient(orgA)
  patientB = await seedPatient(orgB)
})

afterAll(async () => {
  await prisma.organisation.deleteMany({ where: { id: { in: [orgA, orgB] } } })
  await prisma.user.deleteMany({ where: { id: user } })
  await prisma.$disconnect()
})

describe('deletion request', () => {
  it('starts a 30-day grace period and can be cancelled', async () => {
    const requestId = await requestDeletion({
      orgId: orgA,
      patientId: patientA,
      requestedBy: user,
    })

    const [request] = await deletionRequestsFor(orgA, patientA)
    expect(request).toMatchObject({ id: requestId, status: 'PENDING', receipt: null })
    const days = (request!.executeAfter.getTime() - request!.requestedAt.getTime()) / 86_400_000
    expect(Math.round(days)).toBe(30)

    await expect(
      requestDeletion({ orgId: orgA, patientId: patientA, requestedBy: user }),
    ).rejects.toBeInstanceOf(DeletionError)

    await cancelDeletion(orgA, requestId, user)
    const after = await deletionRequestsFor(orgA, patientA)
    expect(after.map((item) => item.status)).toEqual(['CANCELLED'])

    // A cancelled request removes nothing, even if the grace date has passed.
    await withOrg(orgA, (tx) =>
      tx.deletionRequest.update({
        where: { id: requestId },
        data: { executeAfter: new Date(Date.now() - 1000) },
      }),
    )
    const nothing = await purgeDuePatients({ remove: async () => undefined })
    expect(nothing).toEqual({ purged: 0, failed: 0 })
  }, 60_000)

  it('refuses a patient in another organisation', async () => {
    await expect(
      requestDeletion({ orgId: orgB, patientId: patientA, requestedBy: user }),
    ).rejects.toSatisfy(
      (error: unknown) => error instanceof DeletionError && error.code === 'not_found',
    )
  })
})

describe('purge', () => {
  it('removes every row and object for the patient and stores a receipt', async () => {
    const requestId = await requestDeletion({
      orgId: orgA,
      patientId: patientA,
      subjectUserId: user,
      requestedBy: user,
    })
    // A consumer consent names the subject, not the patient, so the purge also
    // has to clear it.
    await withOrg(orgA, (tx) =>
      tx.consent.create({
        data: {
          orgId: orgA,
          subjectUserId: user,
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'test' },
        },
      }),
    )
    await withOrg(orgA, (tx) =>
      tx.deletionRequest.update({
        where: { id: requestId },
        data: { executeAfter: new Date(Date.now() - 1000) },
      }),
    )

    const removed: string[] = []
    const result = await purgeDuePatients({
      remove: async (key) => {
        removed.push(key)
      },
    })
    expect(result.purged).toBeGreaterThanOrEqual(1)

    const counts = await withOrg(orgA, async (tx) => ({
      patient: await tx.patient.count({ where: { id: patientA } }),
      studies: await tx.ecgStudy.count({ where: { patientId: patientA } }),
      files: await tx.ecgFile.count({ where: { study: { patientId: patientA } } }),
      runs: await tx.analysisRun.count({ where: { study: { patientId: patientA } } }),
      reports: await tx.report.count({ where: { study: { patientId: patientA } } }),
      reviews: await tx.reviewDecision.count({ where: { study: { patientId: patientA } } }),
    }))
    expect(counts).toEqual({ patient: 0, studies: 0, files: 0, runs: 0, reports: 0, reviews: 0 })
    expect(
      await withOrg(orgA, (tx) => tx.patient.findFirst({ where: { id: patientA } })),
    ).toBeNull()
    expect(
      await withOrg(orgA, (tx) =>
        tx.consent.count({
          where: { OR: [{ patientId: patientA }, { subjectUserId: user }] },
        }),
      ),
    ).toBe(0)

    // The untouched tenant still has all of its data.
    expect(await withOrg(orgB, (tx) => tx.ecgStudy.count({ where: { patientId: patientB } }))).toBe(
      1,
    )

    const [request] = await deletionRequestsFor(orgA, patientA)
    expect(request).toMatchObject({ id: requestId, status: 'COMPLETED' })
    expect(request?.receipt).toMatchObject({
      studies: 1,
      files: 1,
      runs: 1,
      reports: 1,
      reviews: 1,
      consents: 2,
      objects: 1,
    })
    expect(removed).toHaveLength(1)

    const audit = await withOrg(orgA, (tx) =>
      tx.auditEvent.findFirst({
        where: { action: 'patient.purge', targetId: patientA },
        orderBy: { createdAt: 'desc' },
      }),
    )
    expect(audit).not.toBeNull()
    expect(audit?.meta).toMatchObject({ requestId, studies: 1, objects: 1 })
  }, 60_000)
})
