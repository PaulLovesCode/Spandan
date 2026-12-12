import type { Prisma } from '@prisma/client'
import { reportPayloadSchema, type ReportPayload } from './report/payload'
import { withOrg } from './scope'
import { writeAudit } from './audit'

export type ExportFile = {
  mime: string
  bytes: number
  sha256: string
  pageCount: number | null
  createdAt: string
}

export type ExportReport = {
  id: string
  runId: string
  kind: string
  language: string
  status: string
  triageLevel: string
  verifiedAt: string | null
  reviewer: { name: string; registration: string | null } | null
}

export type ExportStudy = {
  id: string
  inputType: string
  status: string
  quality: Prisma.JsonValue | null
  failureCode: string | null
  capturedAt: string | null
  createdAt: string
  files: ExportFile[]
  runs: {
    id: string
    modelVersion: string
    createdAt: string
    /** AI-assisted analysis, exactly as the run wrote it. Never edited. */
    analysis: ReportPayload | null
  }[]
  reports: ExportReport[]
  reviews: {
    action: string
    notes: string | null
    changes: Prisma.JsonValue | null
    decidedAt: string
    reviewer: string
    reviewerRegistration: string | null
  }[]
}

export type PatientExport = {
  format: 'spandan-export/1'
  exportedAt: string
  patient: {
    id: string
    fullName: string
    externalRef: string | null
    ageYears: number | null
    sex: string
    phone: string | null
    createdAt: string
  }
  consents: {
    id: string
    purpose: string
    version: string
    grantedAt: string
    withdrawnAt: string | null
  }[]
  studies: ExportStudy[]
  deletionRequests: {
    id: string
    status: string
    requestedAt: string
    executeAfter: string
    completedAt: string | null
    receipt: Prisma.JsonValue | null
  }[]
}

/**
 * T-022: everything held about one patient, in one JSON document. Storage keys
 * are internal and omitted; the SHA-256 lets a lab match an exported file to the
 * original it uploaded.
 */
export async function patientExport(
  orgId: string,
  patientId: string,
  options: { subjectUserId?: string | null; actorUserId: string | null } = {
    actorUserId: null,
  },
): Promise<PatientExport | null> {
  return withOrg(orgId, async (tx) => {
    const patient = await tx.patient.findFirst({
      where: { id: patientId, orgId },
      select: {
        id: true,
        fullName: true,
        externalRef: true,
        ageYears: true,
        sex: true,
        phone: true,
        createdAt: true,
      },
    })
    if (!patient) return null

    const [consents, studies, deletionRequests] = await Promise.all([
      tx.consent.findMany({
        where: {
          orgId,
          OR: [
            { patientId },
            ...(options.subjectUserId ? [{ subjectUserId: options.subjectUserId }] : []),
          ],
        },
        orderBy: { grantedAt: 'asc' },
        select: {
          id: true,
          purpose: true,
          version: true,
          grantedAt: true,
          withdrawnAt: true,
        },
      }),
      tx.ecgStudy.findMany({
        where: { orgId, patientId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          inputType: true,
          status: true,
          quality: true,
          failureCode: true,
          capturedAt: true,
          createdAt: true,
          files: {
            select: { mime: true, bytes: true, sha256: true, pageCount: true, createdAt: true },
          },
          analysisRuns: {
            orderBy: { createdAt: 'asc' },
            select: { id: true, modelVersion: true, createdAt: true, output: true },
          },
          reports: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              runId: true,
              kind: true,
              language: true,
              status: true,
              triageLevel: true,
              verifiedAt: true,
              reviewer: { select: { name: true, registrationNumber: true } },
            },
          },
          reviews: {
            orderBy: { decidedAt: 'asc' },
            select: {
              action: true,
              notes: true,
              changes: true,
              decidedAt: true,
              reviewer: { select: { name: true, registrationNumber: true } },
            },
          },
        },
      }),
      tx.deletionRequest.findMany({
        where: { orgId, patientId },
        orderBy: { requestedAt: 'asc' },
        select: {
          id: true,
          status: true,
          requestedAt: true,
          executeAfter: true,
          completedAt: true,
          receipt: true,
        },
      }),
    ])

    await writeAudit(
      tx,
      { orgId, userId: options.actorUserId },
      {
        action: 'patient.export',
        targetType: 'patient',
        targetId: patientId,
        meta: { studies: studies.length, format: 'json' },
      },
    )

    return {
      format: 'spandan-export/1',
      exportedAt: new Date().toISOString(),
      patient: {
        ...patient,
        createdAt: patient.createdAt.toISOString(),
      },
      consents: consents.map((consent) => ({
        ...consent,
        grantedAt: consent.grantedAt.toISOString(),
        withdrawnAt: consent.withdrawnAt?.toISOString() ?? null,
      })),
      studies: studies.map(({ files, analysisRuns, reports, reviews, ...study }) => ({
        ...study,
        capturedAt: study.capturedAt?.toISOString() ?? null,
        createdAt: study.createdAt.toISOString(),
        files: files.map((file) => ({ ...file, createdAt: file.createdAt.toISOString() })),
        runs: analysisRuns.map((run) => {
          const parsed = run.output ? reportPayloadSchema.safeParse(run.output) : null
          return {
            id: run.id,
            modelVersion: run.modelVersion,
            createdAt: run.createdAt.toISOString(),
            analysis: parsed?.success ? parsed.data : null,
          }
        }),
        reports: reports.map((report) => ({
          id: report.id,
          runId: report.runId,
          kind: report.kind,
          language: report.language,
          status: report.status,
          triageLevel: report.triageLevel,
          verifiedAt: report.verifiedAt?.toISOString() ?? null,
          reviewer: report.reviewer
            ? { name: report.reviewer.name, registration: report.reviewer.registrationNumber }
            : null,
        })),
        reviews: reviews.map((review) => ({
          action: review.action,
          notes: review.notes,
          changes: review.changes,
          decidedAt: review.decidedAt.toISOString(),
          reviewer: review.reviewer.name,
          reviewerRegistration: review.reviewer.registrationNumber,
        })),
      })),
      deletionRequests: deletionRequests.map((request) => ({
        ...request,
        requestedAt: request.requestedAt.toISOString(),
        executeAfter: request.executeAfter.toISOString(),
        completedAt: request.completedAt?.toISOString() ?? null,
      })),
    }
  })
}

/**
 * Runs behind the printable reports for one patient, oldest first. The PDF
 * export renders each report through the same verified-aware case view.
 */
export async function patientReportRuns(
  orgId: string,
  patientId: string,
): Promise<{ runId: string }[]> {
  return withOrg(orgId, (tx) =>
    tx.report.findMany({
      where: { orgId, study: { patientId } },
      orderBy: { createdAt: 'asc' },
      select: { runId: true },
    }),
  )
}

/** The consumer workspace owns exactly one patient; null if provisioning failed. */
export async function ownPatientId(orgId: string): Promise<string | null> {
  const patient = await withOrg(orgId, (tx) =>
    tx.patient.findFirst({ where: { orgId }, select: { id: true }, orderBy: { createdAt: 'asc' } }),
  )
  return patient?.id ?? null
}
