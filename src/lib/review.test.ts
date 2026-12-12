import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from './db'
import { isVerified, type ReportPayload } from './report/payload'
import {
  claimReview,
  decideReview,
  reopenReview,
  releaseReview,
  reviewCase,
  reviewQueue,
  ReviewError,
  setRegistrationNumber,
} from './review'
import { withOrg } from './scope'
import { syntheticReportPayload } from '@/test/fixtures/report-payload'

const orgA = randomUUID()
const orgB = randomUUID()
const reviewerA = randomUUID()
const reviewerB = randomUUID()
const admin = randomUUID()
const patientA = randomUUID()

function payloadFor(level: 'red' | 'amber' | 'green' | 'unknown'): ReportPayload {
  const base = syntheticReportPayload()
  return {
    ...base,
    triage: {
      level,
      reasonCodes: [],
      nextStep:
        level === 'red'
          ? 'Seek emergency care now.'
          : level === 'amber'
            ? 'Show this ECG to a doctor today.'
            : 'Keep your regular check-ups.',
    },
  }
}

async function createCase(
  orgId: string,
  level: 'red' | 'amber' | 'green' | 'unknown',
): Promise<{ studyId: string; runId: string }> {
  return withOrg(orgId, async (tx) => {
    const consent = await tx.consent.create({
      data: {
        orgId,
        patientId: patientA,
        purpose: 'ANALYSIS',
        version: 'v1.0',
        evidence: { source: 'test', fixture: randomUUID() },
      },
    })
    const study = await tx.ecgStudy.create({
      data: {
        orgId,
        patientId: patientA,
        consentId: consent.id,
        inputType: 'WFDB',
        status: 'ANALYSED',
        quality: { verdict: 'ok', reasons: [] },
        qualityCheckedAt: new Date(),
      },
    })
    const run = await tx.analysisRun.create({
      data: { orgId, studyId: study.id, modelVersion: 'stub-0.1', output: payloadFor(level) },
    })
    return { studyId: study.id, runId: run.id }
  })
}

afterAll(async () => {
  await prisma.organisation.deleteMany({ where: { id: { in: [orgA, orgB] } } })
  await prisma.user.deleteMany({ where: { id: { in: [reviewerA, reviewerB, admin] } } })
  await prisma.$disconnect()
})

describe('review queue and claim', () => {
  it('sorts urgent first, hides finished cases, and never crosses tenants', async () => {
    await prisma.organisation.createMany({
      data: [
        { id: orgA, name: 'Synthetic Review Clinic', type: 'CLINIC' },
        { id: orgB, name: 'Synthetic Other Clinic', type: 'CLINIC' },
      ],
    })
    await prisma.user.createMany({
      data: [
        { id: reviewerA, name: 'Synthetic Reviewer A', email: `a-${orgA}@example.test` },
        { id: reviewerB, name: 'Synthetic Reviewer B', email: `b-${orgA}@example.test` },
        { id: admin, name: 'Synthetic Admin', email: `admin-${orgA}@example.test` },
      ],
    })
    await withOrg(orgA, (tx) =>
      tx.patient.create({
        data: {
          id: patientA,
          orgId: orgA,
          fullName: 'Synthetic Review Patient',
          ageYears: 52,
          sex: 'MALE',
        },
      }),
    )

    const green = await createCase(orgA, 'green')
    const red = await createCase(orgA, 'red')
    const queue = await reviewQueue(orgA, reviewerA)
    expect(queue.map((item) => item.runId)).toEqual([red.runId, green.runId])
    expect(await reviewQueue(orgB, reviewerA)).toEqual([])

    const reportId = await claimReview(orgA, green.runId, { userId: reviewerA })
    expect(reportId).toBeTruthy()

    const queuedAgain = await reviewQueue(orgA, reviewerA)
    const claimed = queuedAgain.find((item) => item.runId === green.runId)
    expect(claimed?.claim).toEqual({ reviewerName: 'Synthetic Reviewer A', mine: true })
    expect(await reviewQueue(orgA, reviewerB).then((q) => q[1]?.claim?.mine)).toBe(false)

    // Same reviewer is idempotent; a second reviewer is refused by the app check.
    expect(await claimReview(orgA, green.runId, { userId: reviewerA })).toBe(reportId)
    await expect(claimReview(orgA, green.runId, { userId: reviewerB })).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'claimed'),
    )

    // The partial unique index is the real lock, not the check above.
    await expect(
      withOrg(orgA, (tx) =>
        tx.reviewAssignment.create({ data: { orgId: orgA, reportId, reviewerId: reviewerB } }),
      ),
    ).rejects.toThrow()

    await expect(claimReview(orgB, red.runId, { userId: reviewerA })).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'not_found'),
    )
    expect(await reviewCase(orgB, red.runId, reviewerA)).toBeNull()
  }, 60_000)
})

describe('review decisions', () => {
  it('requires a credential, verifies irreversibly, and preserves the AI value on override', async () => {
    const { runId, studyId } = await createCase(orgA, 'green')
    const reportId = await claimReview(orgA, runId, { userId: reviewerA })

    await expect(
      decideReview(orgA, runId, { userId: reviewerA }, { action: 'VERIFY' }),
    ).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'missing_registration'),
    )

    await setRegistrationNumber(orgA, reviewerA, 'SYNTHETIC-REG-0001')
    await decideReview(
      orgA,
      runId,
      { userId: reviewerA },
      { action: 'VERIFY', notes: 'Read in full.' },
    )

    let review = await reviewCase(orgA, runId, reviewerA)
    expect(review?.report?.status).toBe('VERIFIED')
    expect(review?.report?.reviewer?.registration).toBe('SYNTHETIC-REG-0001')
    expect(review?.displayPayload.review?.reviewerName).toBe('Synthetic Reviewer A')
    expect(isVerified(review!.displayPayload)).toBe(true)
    expect((await reviewQueue(orgA, reviewerA)).some((item) => item.runId === runId)).toBe(false)

    // The stored AI run is untouched: status is still the AI draft.
    const stored = await withOrg(orgA, (tx) =>
      tx.analysisRun.findUnique({ where: { id: runId }, select: { output: true } }),
    )
    expect((stored?.output as ReportPayload).meta.status).toBe('ai_only')

    await expect(
      decideReview(
        orgA,
        runId,
        { userId: reviewerA },
        { action: 'REJECT', notes: 'Changed my mind.' },
      ),
    ).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'decided'),
    )

    // Only admin reopens; it returns to the queue with the old decision intact.
    await reopenReview(orgA, reportId, { userId: admin })
    expect((await reviewQueue(orgA, reviewerA)).some((item) => item.runId === runId)).toBe(true)

    await claimReview(orgA, runId, { userId: reviewerB })
    await setRegistrationNumber(orgA, reviewerB, 'SYNTHETIC-REG-0002')
    await decideReview(
      orgA,
      runId,
      { userId: reviewerB },
      {
        action: 'OVERRIDE',
        notes: 'Rate is higher than the AI read.',
        triageLevel: 'amber',
        nextStep: 'Show this ECG to a doctor today.',
      },
    )

    review = await reviewCase(orgA, runId, reviewerB)
    expect(review?.report?.triageLevel).toBe('amber')
    expect(review?.aiPayload.triage.level).toBe('green')
    expect(review?.displayPayload.triage.level).toBe('amber')
    expect(review?.displayPayload.review?.decision).toBe('overridden')
    expect((stored?.output as ReportPayload).triage.level).toBe('green')

    const override = review?.decisions.find((decision) => decision.action === 'OVERRIDE')
    expect(override?.changes).toMatchObject({
      triage: { before: 'green', after: 'amber' },
    })
    expect(studyId).toBeTruthy()
  }, 60_000)

  it('rejects a case, keeps the report AI-only, and removes it from the queue', async () => {
    const { runId } = await createCase(orgA, 'amber')
    await claimReview(orgA, runId, { userId: reviewerA })

    await expect(
      decideReview(orgA, runId, { userId: reviewerA }, { action: 'REJECT', notes: 'no' }),
    ).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'invalid'),
    )

    await decideReview(
      orgA,
      runId,
      { userId: reviewerA },
      { action: 'REJECT', notes: 'Recording is unreadable, retake needed.' },
    )

    const review = await reviewCase(orgA, runId, reviewerA)
    expect(review?.report?.status).toBe('AI_ONLY')
    expect(review?.displayPayload.meta.status).toBe('ai_only')
    expect(review?.decisions[0]?.action).toBe('REJECT')
    expect((await reviewQueue(orgA, reviewerA)).some((item) => item.runId === runId)).toBe(false)

    // A release on a finished case and a second decision both fail closed.
    await expect(releaseReview(orgA, review!.report!.id, { userId: reviewerA })).rejects.toSatisfy(
      (error) => Boolean(error instanceof ReviewError && error.code === 'not_claimed'),
    )
    await expect(
      decideReview(orgA, runId, { userId: reviewerA }, { action: 'VERIFY' }),
    ).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'not_claimed'),
    )
  }, 60_000)

  it('refuses to upgrade a cannot_assess input and release frees the claim', async () => {
    const { runId } = await createCase(orgA, 'unknown')
    await claimReview(orgA, runId, { userId: reviewerA })
    await setRegistrationNumber(orgA, reviewerA, 'SYNTHETIC-REG-0001')

    await expect(
      decideReview(
        orgA,
        runId,
        { userId: reviewerA },
        {
          action: 'OVERRIDE',
          notes: 'Looks fine to me.',
          triageLevel: 'green',
          nextStep: 'No action needed.',
        },
      ),
    ).rejects.toSatisfy((error) =>
      Boolean(error instanceof ReviewError && error.code === 'invalid'),
    )

    const review = await reviewCase(orgA, runId, reviewerA)
    await releaseReview(orgA, review!.report!.id, { userId: reviewerA })
    const after = await reviewCase(orgA, runId, reviewerA)
    expect(after?.claim).toBeNull()

    // Another reviewer can pick it up after release.
    await claimReview(orgA, runId, { userId: reviewerB })
    expect((await reviewCase(orgA, runId, reviewerB))?.claim?.reviewerName).toBe(
      'Synthetic Reviewer B',
    )
  }, 60_000)
})
