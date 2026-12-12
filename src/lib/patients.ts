import { reportPayloadSchema, type ReportPayload } from './report/payload'
import { withOrg } from './scope'

/** T-019 list page size. Keep the page small enough to scan and to query fast. */
export const PATIENTS_PAGE_SIZE = 25

export type PatientRow = {
  id: string
  fullName: string
  externalRef: string | null
  ageYears: number | null
  sex: string
  createdAt: Date
  lastStudy: {
    id: string
    inputType: string
    status: string
    failureCode: string | null
    createdAt: Date
  } | null
}

export type PatientPage = {
  patients: PatientRow[]
  total: number
  page: number
  pageCount: number
  query: string
}

/**
 * Tenant-scoped patient search. An empty query lists newest first; a query
 * matches the name or the clinic reference. RLS also enforces the org, so a
 * missing `orgId` filter cannot leak another clinic's rows.
 * shortcut: `contains` is an ILIKE scan; add pg_trgm when a clinic passes a
 * few thousand patients.
 */
export async function listPatients(
  orgId: string,
  options: { q?: string; page?: number } = {},
): Promise<PatientPage> {
  const query = (options.q ?? '').trim().slice(0, 80)
  const requestedPage = Math.max(1, Math.trunc(options.page ?? 1))
  const where = {
    orgId,
    ...(query
      ? {
          OR: [
            { fullName: { contains: query, mode: 'insensitive' as const } },
            { externalRef: { contains: query, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  }

  return withOrg(orgId, async (tx) => {
    const total = await tx.patient.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / PATIENTS_PAGE_SIZE))
    const page = Math.min(requestedPage, pageCount)
    const rows = await tx.patient.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * PATIENTS_PAGE_SIZE,
      take: PATIENTS_PAGE_SIZE,
      select: {
        id: true,
        fullName: true,
        externalRef: true,
        ageYears: true,
        sex: true,
        createdAt: true,
        studies: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            inputType: true,
            status: true,
            failureCode: true,
            createdAt: true,
          },
        },
      },
    })

    return {
      patients: rows.map(({ studies, ...patient }) => ({
        ...patient,
        lastStudy: studies[0] ?? null,
      })),
      total,
      page,
      pageCount,
      query,
    }
  })
}

export type QualitySummary = {
  verdict: 'ok' | 'retake' | 'deferred'
  reasons: string[]
}

export type TimelineReview = {
  action: string
  notes: string | null
  decidedAt: Date
  reviewerName: string
}

export type TimelineRun = {
  id: string
  modelVersion: string
  createdAt: Date
  report: ReportPayload | null
}

export type TimelineStudy = {
  id: string
  inputType: string
  status: string
  failureCode: string | null
  capturedAt: Date | null
  createdAt: Date
  quality: QualitySummary | null
  run: TimelineRun | null
  reviews: TimelineReview[]
}

export type PatientTimeline = {
  patient: {
    id: string
    fullName: string
    externalRef: string | null
    ageYears: number | null
    sex: string
    phone: string | null
    createdAt: Date
  }
  studies: TimelineStudy[]
}

/**
 * Internal quality JSON is untyped on purpose; only the verdict and reason codes
 * are read here, and anything unrecognised is treated as "not measured".
 */
function qualitySummary(value: unknown): QualitySummary | null {
  if (!value || typeof value !== 'object') return null
  const record = value as { verdict?: unknown; reasons?: unknown }
  if (record.verdict !== 'ok' && record.verdict !== 'retake' && record.verdict !== 'deferred') {
    return null
  }
  return {
    verdict: record.verdict,
    reasons: Array.isArray(record.reasons)
      ? record.reasons.filter((reason): reason is string => typeof reason === 'string')
      : [],
  }
}

/**
 * One patient with their studies, the latest analysis run, and every review
 * decision. Returns null when the patient is not in the caller's org, so the
 * page can 404 instead of confirming an id exists elsewhere.
 * shortcut: latest 50 studies; add pagination when a patient history grows past that.
 */
export async function patientTimeline(
  orgId: string,
  patientId: string,
): Promise<PatientTimeline | null> {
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

    const studies = await tx.ecgStudy.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        inputType: true,
        status: true,
        failureCode: true,
        capturedAt: true,
        createdAt: true,
        quality: true,
        analysisRuns: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, modelVersion: true, createdAt: true, output: true },
        },
        reviews: {
          orderBy: { decidedAt: 'desc' },
          select: {
            action: true,
            notes: true,
            decidedAt: true,
            reviewer: { select: { name: true } },
          },
        },
      },
    })

    return {
      patient,
      studies: studies.map(({ analysisRuns, reviews, quality, ...study }) => {
        const run = analysisRuns[0]
        const parsed = run?.output ? reportPayloadSchema.safeParse(run.output) : null
        return {
          ...study,
          quality: qualitySummary(quality),
          run: run
            ? {
                id: run.id,
                modelVersion: run.modelVersion,
                createdAt: run.createdAt,
                report: parsed?.success ? parsed.data : null,
              }
            : null,
          reviews: reviews.map((review) => ({
            action: review.action,
            notes: review.notes,
            decidedAt: review.decidedAt,
            reviewerName: review.reviewer.name,
          })),
        }
      }),
    }
  })
}
