import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from './db'
import { listPatients, patientTimeline } from './patients'
import { withOrg } from './scope'
import { syntheticReportPayload } from '@/test/fixtures/report-payload'

const orgA = randomUUID()
const orgB = randomUUID()

afterAll(async () => {
  await prisma.organisation.deleteMany({ where: { id: { in: [orgA, orgB] } } })
  await prisma.$disconnect()
})

describe('clinic patient list', () => {
  it('paginates 500 patients, searches name and ref, and never crosses tenants', async () => {
    await prisma.organisation.createMany({
      data: [
        { id: orgA, name: 'Synthetic Clinic A', type: 'CLINIC' },
        { id: orgB, name: 'Synthetic Clinic B', type: 'CLINIC' },
      ],
    })

    await withOrg(orgA, (tx) =>
      tx.patient.createMany({
        data: Array.from({ length: 500 }, (_, index) => ({
          orgId: orgA,
          fullName: `Synthetic Patient ${String(index + 1).padStart(3, '0')}`,
          externalRef: `REF-${String(index + 1).padStart(3, '0')}`,
          ageYears: 20 + (index % 60),
          sex: index % 2 === 0 ? ('FEMALE' as const) : ('MALE' as const),
        })),
      }),
    )
    const otherPatient = await withOrg(orgB, (tx) =>
      tx.patient.create({ data: { orgId: orgB, fullName: 'Synthetic Other Tenant' } }),
    )

    const first = await listPatients(orgA, { page: 1 })
    expect(first.total).toBe(500)
    expect(first.patients).toHaveLength(25)
    expect(first.pageCount).toBe(20)

    const last = await listPatients(orgA, { page: 20 })
    expect(last.patients).toHaveLength(25)
    expect(last.page).toBe(20)

    const byRef = await listPatients(orgA, { q: 'REF-042' })
    expect(byRef.patients.map((patient) => patient.externalRef)).toEqual(['REF-042'])

    const byName = await listPatients(orgA, { q: 'Patient 250' })
    expect(byName.patients.map((patient) => patient.fullName)).toEqual(['Synthetic Patient 250'])

    const otherList = await listPatients(orgB, {})
    expect(otherList.patients.map((patient) => patient.id)).toEqual([otherPatient.id])

    // AC: a page of 500 patients returns in under a second. Warm the client first
    // so the assertion measures the query, not the first prepared statement.
    await listPatients(orgA, { page: 2 })
    const started = performance.now()
    await listPatients(orgA, { page: 3 })
    expect(performance.now() - started).toBeLessThan(1000)
  }, 60_000)
})

describe('patient timeline', () => {
  it('returns the latest run and refuses a cross-tenant id', async () => {
    const patient = await withOrg(orgA, (tx) =>
      tx.patient.create({ data: { orgId: orgA, fullName: 'Synthetic Timeline Patient' } }),
    )
    const { studyId, runId } = await withOrg(orgA, async (tx) => {
      const consent = await tx.consent.create({
        data: {
          orgId: orgA,
          patientId: patient.id,
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'test', fixture: randomUUID() },
        },
      })
      const study = await tx.ecgStudy.create({
        data: {
          orgId: orgA,
          patientId: patient.id,
          consentId: consent.id,
          inputType: 'PDF',
          status: 'ANALYSED',
          quality: { verdict: 'ok', reasons: [] },
          qualityCheckedAt: new Date(),
        },
      })
      const run = await tx.analysisRun.create({
        data: {
          orgId: orgA,
          studyId: study.id,
          modelVersion: 'stub-0.1',
          output: syntheticReportPayload(),
        },
      })
      return { studyId: study.id, runId: run.id }
    })

    const timeline = await patientTimeline(orgA, patient.id)
    expect(timeline?.patient.fullName).toBe('Synthetic Timeline Patient')
    expect(timeline?.studies).toHaveLength(1)
    expect(timeline?.studies[0]?.id).toBe(studyId)
    expect(timeline?.studies[0]?.quality?.verdict).toBe('ok')
    expect(timeline?.studies[0]?.run?.report?.findings[0]?.label).toBe('Synthetic finding')

    expect(await patientTimeline(orgB, patient.id)).toBeNull()

    // ADR-008: a run is append-only, even inside its own org.
    await expect(
      withOrg(orgA, (tx) =>
        tx.analysisRun.update({ where: { id: runId }, data: { modelVersion: 'edited' } }),
      ),
    ).rejects.toThrow(/append-only/)

    expect(await withOrg(orgB, (tx) => tx.analysisRun.findMany())).toEqual([])
  }, 60_000)
})
