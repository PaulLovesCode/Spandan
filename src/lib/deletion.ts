import { Prisma, type DeletionStatus } from '@prisma/client'
import { prisma } from './db'
import { withOrg } from './scope'
import { writeAudit } from './audit'
import { deleteObject } from './storage'

export const DELETION_GRACE_DAYS = 30

export type DeletionErrorCode = 'not_found' | 'already_requested' | 'invalid'
export class DeletionError extends Error {
  constructor(readonly code: DeletionErrorCode) {
    super(code)
    this.name = 'DeletionError'
  }
}

export type DeletionReceipt = {
  studies: number
  files: number
  runs: number
  reports: number
  reviews: number
  consents: number
  objects: number
  purgedAt: string
}

export type DeletionRequestView = {
  id: string
  status: DeletionStatus
  requestedAt: Date
  executeAfter: Date
  cancelledAt: Date | null
  completedAt: Date | null
  receipt: DeletionReceipt | null
}

export type RequestDeletionInput = {
  orgId: string
  patientId: string
  subjectUserId?: string | null
  requestedBy: string | null
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function receiptOf(value: unknown): DeletionReceipt | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const keys = ['studies', 'files', 'runs', 'reports', 'reviews', 'consents', 'objects'] as const
  if (keys.some((key) => typeof record[key] !== 'number')) return null
  if (typeof record.purgedAt !== 'string') return null
  return record as DeletionReceipt
}

/**
 * T-022: a request starts a 30-day grace period. Nothing is removed on request,
 * so a mistake is reversible; the purge job does the hard delete after the
 * grace window and records a receipt on this row.
 */
export async function requestDeletion(input: RequestDeletionInput): Promise<string> {
  try {
    return await withOrg(input.orgId, async (tx) => {
      const patient = await tx.patient.findFirst({
        where: { id: input.patientId, orgId: input.orgId },
        select: { id: true },
      })
      if (!patient) throw new DeletionError('not_found')

      const request = await tx.deletionRequest.create({
        data: {
          orgId: input.orgId,
          patientId: patient.id,
          subjectUserId: input.subjectUserId ?? null,
          requestedBy: input.requestedBy,
          executeAfter: new Date(Date.now() + DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000),
        },
        select: { id: true },
      })
      await writeAudit(
        tx,
        { orgId: input.orgId, userId: input.requestedBy },
        {
          action: 'patient.deletion_request',
          targetType: 'deletion_request',
          targetId: request.id,
          meta: { graceDays: DELETION_GRACE_DAYS },
        },
      )
      return request.id
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw new DeletionError('already_requested')
    throw error
  }
}

/** Cancelling is only possible while the request is pending. */
export async function cancelDeletion(
  orgId: string,
  requestId: string,
  userId: string,
): Promise<void> {
  await withOrg(orgId, async (tx) => {
    const cancelled = await tx.deletionRequest.updateMany({
      where: { id: requestId, orgId, status: 'PENDING' },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    })
    if (cancelled.count === 0) throw new DeletionError('not_found')
    await writeAudit(
      tx,
      { orgId, userId },
      { action: 'patient.deletion_cancel', targetType: 'deletion_request', targetId: requestId },
    )
  })
}

export async function deletionRequestsFor(
  orgId: string,
  patientId: string,
): Promise<DeletionRequestView[]> {
  const rows = await withOrg(orgId, (tx) =>
    tx.deletionRequest.findMany({
      where: { orgId, patientId },
      orderBy: { requestedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        status: true,
        requestedAt: true,
        executeAfter: true,
        cancelledAt: true,
        completedAt: true,
        receipt: true,
      },
    }),
  )
  return rows.map((row) => ({ ...row, receipt: receiptOf(row.receipt) }))
}

export type PurgeDeps = { remove?: (key: string) => Promise<void> }

/**
 * Hard delete for one due request: objects first, then rows in dependency
 * order. If an object cannot be removed, no row is touched and the request
 * stays pending, so the next run retries the whole purge.
 */
async function purgePatient(
  orgId: string,
  request: { id: string; patientId: string; subjectUserId: string | null },
  deps: PurgeDeps,
): Promise<DeletionReceipt> {
  const files = await withOrg(orgId, (tx) =>
    tx.ecgFile.findMany({
      where: { orgId, study: { patientId: request.patientId } },
      select: { storageKey: true },
    }),
  )
  const remove = deps.remove ?? deleteObject
  for (const file of files) await remove(file.storageKey)

  return withOrg(orgId, async (tx) => {
    const where = { orgId, patientId: request.patientId }
    const studyScope = { orgId, study: { patientId: request.patientId } }
    const [runs, reports, reviews, assignments] = await Promise.all([
      tx.analysisRun.count({ where: studyScope }),
      tx.report.count({ where: studyScope }),
      tx.reviewDecision.count({ where: studyScope }),
      tx.reviewAssignment.count({
        where: { orgId, report: { study: { patientId: request.patientId } } },
      }),
    ])

    // Reports, runs, files, decisions and assignments cascade from the study.
    const studies = await tx.ecgStudy.deleteMany({ where })
    const removedConsents = await tx.consent.deleteMany({
      where: {
        orgId,
        OR: [
          { patientId: request.patientId },
          ...(request.subjectUserId ? [{ subjectUserId: request.subjectUserId }] : []),
        ],
      },
    })
    const patients = await tx.patient.deleteMany({
      where: { id: request.patientId, orgId },
    })

    const receipt: DeletionReceipt = {
      studies: studies.count,
      files: files.length,
      runs,
      reports,
      reviews,
      consents: removedConsents.count,
      objects: files.length,
      purgedAt: new Date().toISOString(),
    }
    await tx.deletionRequest.update({
      where: { id: request.id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        receipt: receipt as unknown as Prisma.InputJsonValue,
      },
    })
    await writeAudit(
      tx,
      { orgId, userId: null },
      {
        action: 'patient.purge',
        targetType: 'patient',
        targetId: request.patientId,
        meta: {
          requestId: request.id,
          studies: receipt.studies,
          files: receipt.files,
          reports: receipt.reports,
          consents: receipt.consents,
          objects: receipt.objects,
          // Recorded so a missing patient on a retried run is explainable.
          assignments,
          patientRemoved: patients.count,
        },
      },
    )
    return receipt
  })
}

/**
 * Worker entry point. RLS reads need an org context, so due work is found per
 * organisation rather than from one cross-tenant query.
 */
export async function purgeDuePatients(
  deps: PurgeDeps = {},
): Promise<{ purged: number; failed: number }> {
  const now = new Date()
  // RLS hides `deletion_request` rows until an org context is set, so due work
  // is found per organisation.
  // shortcut: scans every organisation hourly; add an org index of tenants with
  // pending deletions when the tenant count passes a few thousand.
  const orgs = await prisma.organisation.findMany({ select: { id: true } })

  let purged = 0
  let failed = 0
  for (const org of orgs) {
    const due = await withOrg(org.id, (tx) =>
      tx.deletionRequest.findMany({
        where: { orgId: org.id, status: 'PENDING', executeAfter: { lte: now } },
        select: { id: true, patientId: true, subjectUserId: true },
      }),
    )
    for (const request of due) {
      try {
        await purgePatient(org.id, request, deps)
        purged += 1
      } catch (error) {
        failed += 1
        console.error('[purge] failed for request', request.id, (error as Error).message)
      }
    }
  }
  return { purged, failed }
}
