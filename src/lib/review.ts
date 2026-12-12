import { Prisma } from '@prisma/client'
import { writeAudit } from './audit'
import { reportPayloadSchema, type ReportPayload, type TriageLevel } from './report/payload'
import { withOrg, type ScopedTx } from './scope'

export type ReviewErrorCode =
  | 'not_found'
  | 'no_report'
  | 'claimed'
  | 'not_claimed'
  | 'decided'
  | 'missing_registration'
  | 'invalid'

/** Stable code for the action layer; the page maps each to localised copy. */
export class ReviewError extends Error {
  constructor(readonly code: ReviewErrorCode) {
    super(code)
    this.name = 'ReviewError'
  }
}

export type ReviewActor = {
  userId: string
  ip?: string | null
  userAgent?: string | null
}

const SEVERITY_RANK: Record<TriageLevel, number> = { red: 0, amber: 1, green: 2, unknown: 3 }
const SEVERITY_COLUMN = { red: 'RED', amber: 'AMBER', green: 'GREEN', unknown: 'UNKNOWN' } as const
const REPORT_KIND = { consumer: 'CONSUMER', clinic: 'CLINIC', lab: 'LAB' } as const

/** Queue scans a bounded window; see the shortcut note on `reviewQueue`. */
const QUEUE_SCAN_LIMIT = 200

export type ReviewQueueItem = {
  runId: string
  studyId: string
  patientId: string
  patientName: string
  patientRef: string
  ageYears: number | null
  sex: string
  createdAt: Date
  triage: TriageLevel
  coverage: ReportPayload['meta']['coverage']
  confidence: number | null
  findingCount: number
  redCount: number
  claim: { reviewerName: string; mine: boolean } | null
}

export type ReviewDecisionView = {
  action: 'VERIFY' | 'OVERRIDE' | 'REJECT'
  notes: string | null
  changes: unknown
  decidedAt: Date
  reviewerName: string
  reviewerRegistration: string | null
  mine: boolean
}

export type ReviewCase = {
  runId: string
  studyId: string
  patientId: string
  patient: { fullName: string; externalRef: string | null; ageYears: number | null; sex: string }
  modelVersion: string
  createdAt: Date
  /** AI payload as written by the analysis run. Never mutated. */
  aiPayload: ReportPayload
  /** Same reading, with the reviewer block only when the report is verified. */
  displayPayload: ReportPayload
  report: {
    id: string
    status: 'DRAFT' | 'AI_ONLY' | 'VERIFIED'
    triageLevel: TriageLevel
    verifiedAt: Date | null
    reviewer: { name: string; registration: string | null } | null
  } | null
  claim: { id: string; reviewerName: string; mine: boolean } | null
  decisions: ReviewDecisionView[]
  quality: { verdict: string; reasons: string[] } | null
}

function payloadOf(value: unknown): ReportPayload | null {
  const parsed = reportPayloadSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

function triageOf(value: string): TriageLevel {
  switch (value) {
    case 'RED':
      return 'red'
    case 'AMBER':
      return 'amber'
    case 'GREEN':
      return 'green'
    default:
      return 'unknown'
  }
}

function qualityOf(value: unknown): { verdict: string; reasons: string[] } | null {
  if (!value || typeof value !== 'object') return null
  const record = value as { verdict?: unknown; reasons?: unknown }
  if (typeof record.verdict !== 'string') return null
  return {
    verdict: record.verdict,
    reasons: Array.isArray(record.reasons)
      ? record.reasons.filter((reason): reason is string => typeof reason === 'string')
      : [],
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

/**
 * A run is finished when its report is verified, or when a reviewer rejected it
 * after the run was produced. A re-analysis creates a newer run and reopens the
 * case, so the timestamp comparison matters.
 */
function isFinished(
  report: { status: string } | null,
  latest: { action: string; decidedAt: Date } | null,
  runCreatedAt: Date,
): boolean {
  if (report?.status === 'VERIFIED') return true
  return Boolean(latest && latest.decidedAt >= runCreatedAt && latest.action === 'REJECT')
}

/**
 * Unreviewed analysis runs, most urgent first. A run with no ORM-readable
 * payload is skipped rather than guessed at.
 * shortcut: scans the latest 200 runs and sorts in memory; move severity to an
 * indexed `report.triageLevel` column read from SQL when the queue passes that.
 */
export async function reviewQueue(orgId: string, viewerId: string): Promise<ReviewQueueItem[]> {
  return withOrg(orgId, async (tx) => {
    const runs = await tx.analysisRun.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      take: QUEUE_SCAN_LIMIT,
      select: {
        id: true,
        createdAt: true,
        output: true,
        study: {
          select: {
            id: true,
            patientId: true,
            patient: { select: { fullName: true, externalRef: true, ageYears: true, sex: true } },
            reviews: {
              orderBy: { decidedAt: 'desc' },
              take: 1,
              select: { action: true, decidedAt: true },
            },
          },
        },
        report: {
          select: {
            id: true,
            status: true,
            assignments: {
              where: { status: 'CLAIMED' },
              select: { reviewerId: true, reviewer: { select: { name: true } } },
            },
          },
        },
      },
    })

    const newestPerStudy = new Map<string, (typeof runs)[number]>()
    for (const run of runs) {
      if (!newestPerStudy.has(run.study.id)) newestPerStudy.set(run.study.id, run)
    }

    const items: ReviewQueueItem[] = []
    for (const run of newestPerStudy.values()) {
      const payload = payloadOf(run.output)
      if (!payload) continue
      if (isFinished(run.report, run.study.reviews[0] ?? null, run.createdAt)) continue
      const active = run.report?.assignments[0]
      items.push({
        runId: run.id,
        studyId: run.study.id,
        patientId: run.study.patientId,
        patientName: run.study.patient.fullName,
        patientRef: run.study.patient.externalRef ?? payload.patient.patientRef,
        ageYears: run.study.patient.ageYears,
        sex: run.study.patient.sex,
        createdAt: run.createdAt,
        triage: payload.triage.level,
        coverage: payload.meta.coverage,
        confidence: payload.meta.confidence,
        findingCount: payload.findings.length,
        redCount: payload.findings.filter((finding) => finding.severity === 'red').length,
        claim: active
          ? { reviewerName: active.reviewer.name, mine: active.reviewerId === viewerId }
          : null,
      })
    }

    return items.sort(
      (a, b) =>
        SEVERITY_RANK[a.triage] - SEVERITY_RANK[b.triage] ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    )
  })
}

function composeVerifiedPayload(
  payload: ReportPayload,
  report: { status: string; verifiedAt: Date | null },
  reviewer: { name: string; registrationNumber: string | null } | null,
  latest: { action: string; notes: string | null; changes: unknown } | null,
): ReportPayload {
  if (report.status !== 'VERIFIED' || !report.verifiedAt || !reviewer?.registrationNumber)
    return payload
  const override = latest?.action === 'OVERRIDE' ? overrideFields(latest.changes) : null
  const composed = {
    ...payload,
    meta: { ...payload.meta, status: 'verified' as const },
    triage: {
      ...payload.triage,
      level: override?.level ?? payload.triage.level,
      nextStep: override?.nextStep ?? payload.triage.nextStep,
    },
    review: {
      reviewerName: reviewer.name,
      reviewerRegNo: reviewer.registrationNumber,
      reviewedAt: report.verifiedAt.toISOString(),
      decision: latest?.action === 'OVERRIDE' ? ('overridden' as const) : ('verified' as const),
      notes: latest?.notes ?? null,
    },
  }
  // A verified payload that breaks the contract must never be shown as verified.
  const parsed = reportPayloadSchema.safeParse(composed)
  return parsed.success ? parsed.data : payload
}

const LEVELS: readonly TriageLevel[] = ['red', 'amber', 'green', 'unknown']

function overrideFields(changes: unknown): { level: TriageLevel | null; nextStep: string | null } {
  if (!changes || typeof changes !== 'object') return { level: null, nextStep: null }
  const record = changes as Record<string, unknown>
  const triage = record.triage as Record<string, unknown> | undefined
  const nextStep = record.nextStep as Record<string, unknown> | undefined
  const level =
    triage && typeof triage.after === 'string' && LEVELS.includes(triage.after as TriageLevel)
      ? (triage.after as TriageLevel)
      : null
  const text =
    nextStep && typeof nextStep.after === 'string' && nextStep.after.trim().length > 0
      ? nextStep.after.trim()
      : null
  return { level, nextStep: text }
}

/** One case by run id, scoped to the caller's org. Null means 404. */
export async function reviewCase(
  orgId: string,
  runId: string,
  viewerId: string,
): Promise<ReviewCase | null> {
  return withOrg(orgId, async (tx) => {
    const run = await tx.analysisRun.findFirst({
      where: { id: runId, orgId },
      select: {
        id: true,
        studyId: true,
        modelVersion: true,
        createdAt: true,
        output: true,
        study: {
          select: {
            patientId: true,
            patient: {
              select: { fullName: true, externalRef: true, ageYears: true, sex: true },
            },
            quality: true,
            reviews: {
              orderBy: { decidedAt: 'desc' },
              select: {
                action: true,
                notes: true,
                changes: true,
                decidedAt: true,
                reviewerId: true,
                reviewer: {
                  select: { name: true, registrationNumber: true },
                },
              },
            },
          },
        },
        report: {
          select: {
            id: true,
            status: true,
            triageLevel: true,
            verifiedAt: true,
            reviewer: { select: { id: true, name: true, registrationNumber: true } },
            assignments: {
              where: { status: 'CLAIMED' },
              select: { id: true, reviewerId: true, reviewer: { select: { name: true } } },
            },
          },
        },
      },
    })
    if (!run) return null
    const aiPayload = payloadOf(run.output)
    if (!aiPayload) return null

    const latest = run.study.reviews[0] ?? null
    const active = run.report?.assignments[0]
    return {
      runId: run.id,
      studyId: run.studyId,
      patientId: run.study.patientId,
      patient: run.study.patient,
      modelVersion: run.modelVersion,
      createdAt: run.createdAt,
      aiPayload,
      displayPayload: run.report
        ? composeVerifiedPayload(aiPayload, run.report, run.report.reviewer, latest)
        : aiPayload,
      report: run.report
        ? {
            id: run.report.id,
            status: run.report.status,
            triageLevel: triageOf(run.report.triageLevel),
            verifiedAt: run.report.verifiedAt,
            reviewer: run.report.reviewer
              ? {
                  name: run.report.reviewer.name,
                  registration: run.report.reviewer.registrationNumber,
                }
              : null,
          }
        : null,
      claim: active
        ? {
            id: active.id,
            reviewerName: active.reviewer.name,
            mine: active.reviewerId === viewerId,
          }
        : null,
      decisions: run.study.reviews.map((review) => ({
        action: review.action,
        notes: review.notes,
        changes: review.changes,
        decidedAt: review.decidedAt,
        reviewerName: review.reviewer.name,
        reviewerRegistration: review.reviewer.registrationNumber,
        mine: review.reviewerId === viewerId,
      })),
      quality: qualityOf(run.study.quality),
    }
  })
}

async function runForClaim(tx: ScopedTx, orgId: string, runId: string) {
  return tx.analysisRun.findFirst({
    where: { id: runId, orgId },
    select: {
      id: true,
      studyId: true,
      createdAt: true,
      output: true,
      study: {
        select: {
          reviews: {
            orderBy: { decidedAt: 'desc' },
            take: 1,
            select: { action: true, decidedAt: true },
          },
        },
      },
      report: { select: { id: true, status: true } },
    },
  })
}

/**
 * Claim a case. The partial unique index on `review_assignment` is the real
 * lock: a racing second claim fails at the database, not in a check-then-write.
 */
export async function claimReview(
  orgId: string,
  runId: string,
  actor: ReviewActor,
): Promise<string> {
  try {
    return await withOrg(orgId, async (tx) => {
      const run = await runForClaim(tx, orgId, runId)
      if (!run) throw new ReviewError('not_found')
      const payload = payloadOf(run.output)
      if (!payload) throw new ReviewError('no_report')
      if (isFinished(run.report, run.study.reviews[0] ?? null, run.createdAt)) {
        throw new ReviewError('decided')
      }

      let reportId = run.report?.id ?? null
      if (!reportId) {
        const report = await tx.report.create({
          data: {
            orgId,
            studyId: run.studyId,
            runId: run.id,
            kind: REPORT_KIND[payload.meta.kind],
            language: payload.meta.language,
            triageLevel: SEVERITY_COLUMN[payload.triage.level],
          },
          select: { id: true },
        })
        reportId = report.id
      }

      const active = await tx.reviewAssignment.findFirst({
        where: { reportId, status: 'CLAIMED' },
        select: { reviewerId: true },
      })
      if (active) {
        if (active.reviewerId === actor.userId) return reportId
        throw new ReviewError('claimed')
      }

      await tx.reviewAssignment.create({
        data: { orgId, reportId, reviewerId: actor.userId },
      })
      await writeAudit(
        tx,
        { orgId, userId: actor.userId },
        {
          action: 'report.claim',
          targetType: 'report',
          targetId: reportId,
          meta: { runId: run.id },
          ip: actor.ip,
          userAgent: actor.userAgent,
        },
      )
      return reportId
    })
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    // Lost a race. Same user => the claim already exists; anyone else => taken.
    const existing = await withOrg(orgId, (tx) =>
      tx.reviewAssignment.findFirst({
        where: { report: { runId }, status: 'CLAIMED' },
        select: { reviewerId: true, reportId: true },
      }),
    )
    if (existing?.reviewerId === actor.userId) return existing.reportId
    throw new ReviewError('claimed')
  }
}

export async function releaseReview(
  orgId: string,
  reportId: string,
  actor: ReviewActor,
): Promise<void> {
  await withOrg(orgId, async (tx) => {
    const assignment = await tx.reviewAssignment.findFirst({
      where: { reportId, reviewerId: actor.userId, status: 'CLAIMED' },
      select: { id: true },
    })
    if (!assignment) throw new ReviewError('not_claimed')
    await tx.reviewAssignment.update({
      where: { id: assignment.id },
      data: { status: 'RELEASED', releasedAt: new Date() },
    })
    await writeAudit(
      tx,
      { orgId, userId: actor.userId },
      {
        action: 'report.release',
        targetType: 'report',
        targetId: reportId,
        ip: actor.ip,
        userAgent: actor.userAgent,
      },
    )
  })
}

export type DecisionInput = {
  action: 'VERIFY' | 'OVERRIDE' | 'REJECT'
  notes?: string
  triageLevel?: TriageLevel
  nextStep?: string
}

/**
 * Record a review decision and finish the case. A VERIFIED report is final for
 * reviewers; only `reopenReview` (admin) puts it back into the queue. The AI
 * payload is never edited: an override keeps the original in `changes`.
 */
export async function decideReview(
  orgId: string,
  runId: string,
  actor: ReviewActor,
  input: DecisionInput,
): Promise<string> {
  return withOrg(orgId, async (tx) => {
    const run = await runForClaim(tx, orgId, runId)
    if (!run) throw new ReviewError('not_found')
    const payload = payloadOf(run.output)
    if (!payload || !run.report) throw new ReviewError('not_claimed')
    if (run.report.status === 'VERIFIED') throw new ReviewError('decided')

    const assignment = await tx.reviewAssignment.findFirst({
      where: { reportId: run.report.id, status: 'CLAIMED' },
      select: { id: true, reviewerId: true },
    })
    if (!assignment) throw new ReviewError('not_claimed')
    if (assignment.reviewerId !== actor.userId) throw new ReviewError('claimed')

    const notes = input.notes?.trim() || null
    if (
      (input.action === 'OVERRIDE' || input.action === 'REJECT') &&
      (!notes || notes.length < 5)
    ) {
      throw new ReviewError('invalid')
    }

    let changes: Prisma.InputJsonValue | undefined
    let reportTriage = SEVERITY_COLUMN[payload.triage.level]
    if (input.action === 'OVERRIDE') {
      const nextStep = input.nextStep?.trim() ?? ''
      // A poor input cannot be upgraded to a definitive level by an override.
      if (
        !input.triageLevel ||
        nextStep.length < 5 ||
        ((payload.meta.coverage === 'cannot_assess' || payload.triage.level === 'unknown') &&
          input.triageLevel !== 'unknown')
      ) {
        throw new ReviewError('invalid')
      }
      reportTriage = SEVERITY_COLUMN[input.triageLevel]
      changes = {
        triage: { before: payload.triage.level, after: input.triageLevel },
        nextStep: { before: payload.triage.nextStep, after: nextStep },
      }
    }

    if (input.action !== 'REJECT') {
      const user = await tx.user.findUnique({
        where: { id: actor.userId },
        select: { registrationNumber: true },
      })
      // Rule 5: never invent a credential; refuse to verify without a real one.
      if (!user?.registrationNumber) throw new ReviewError('missing_registration')
    }
    const now = new Date()
    await tx.reviewDecision.create({
      data: {
        orgId,
        studyId: run.studyId,
        reviewerId: actor.userId,
        action: input.action,
        notes,
        changes,
        decidedAt: now,
      },
    })
    await tx.reviewAssignment.update({
      where: { id: assignment.id },
      data: { status: 'COMPLETED' },
    })
    if (input.action !== 'REJECT') {
      await tx.report.update({
        where: { id: run.report.id },
        data: {
          status: 'VERIFIED',
          reviewerUserId: actor.userId,
          verifiedAt: now,
          triageLevel: reportTriage,
        },
      })
    }
    await writeAudit(
      tx,
      { orgId, userId: actor.userId },
      {
        action:
          input.action === 'REJECT'
            ? 'report.reject'
            : input.action === 'OVERRIDE'
              ? 'report.override'
              : 'report.verify',
        targetType: 'report',
        targetId: run.report.id,
        // Structural facts only: severity and action, never report text.
        meta: { triage: triageOf(reportTriage), action: input.action },
        ip: actor.ip,
        userAgent: actor.userAgent,
      },
    )
    return run.report.id
  })
}

/** Admin-only reversal of a verification. The caller enforces the role. */
export async function reopenReview(
  orgId: string,
  reportId: string,
  actor: ReviewActor,
): Promise<void> {
  await withOrg(orgId, async (tx) => {
    const report = await tx.report.findFirst({
      where: { id: reportId, orgId },
      select: { id: true, status: true },
    })
    if (!report || report.status !== 'VERIFIED') throw new ReviewError('invalid')
    await tx.report.update({
      where: { id: report.id },
      data: { status: 'AI_ONLY', reviewerUserId: null, verifiedAt: null },
    })
    await writeAudit(
      tx,
      { orgId, userId: actor.userId },
      {
        action: 'report.reopen',
        targetType: 'report',
        targetId: report.id,
        meta: { previousStatus: 'VERIFIED' },
        ip: actor.ip,
        userAgent: actor.userAgent,
      },
    )
  })
}

export async function reviewerProfile(
  orgId: string,
  userId: string,
): Promise<{ name: string; registration: string | null } | null> {
  return withOrg(orgId, async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { name: true, registrationNumber: true },
    })
    return user ? { name: user.name, registration: user.registrationNumber } : null
  })
}

/**
 * Save the caller's professional registration number. It is printed as the
 * reviewer credential only on a report they verify; a placeholder is never
 * generated for them.
 */
export async function setRegistrationNumber(
  orgId: string,
  userId: string,
  value: string,
  actor: Omit<ReviewActor, 'userId'> = {},
): Promise<void> {
  const registration = value.trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9 /.-]{2,39}$/.test(registration)) throw new ReviewError('invalid')
  await withOrg(orgId, async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { registrationNumber: registration } })
    // The number itself is a credential, not patient data; keep it out of meta.
    await writeAudit(
      tx,
      { orgId, userId },
      {
        action: 'user.registration',
        targetType: 'user',
        targetId: userId,
        ip: actor.ip ?? null,
        userAgent: actor.userAgent ?? null,
      },
    )
  })
}
