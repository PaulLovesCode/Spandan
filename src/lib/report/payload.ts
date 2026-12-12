import { z } from 'zod'

/**
 * The persisted report contract (docs/REPORT_SPEC.md §1). Renderers only read
 * this shape; anything invalid is rejected before it can reach a patient.
 * A `verified` report without a complete reviewer record is invalid, so a draft
 * can never masquerade as reviewed.
 */

const isoDateTime = z.iso.datetime({ offset: true })

export const measurementSchema = z.object({
  code: z.string().min(1),
  label: z.string().min(1),
  /** Null when the pipeline could not derive it; renders as an em dash. */
  value: z.number().finite().nullable(),
  unit: z.string(),
  refRange: z.string().nullable().optional(),
  source: z.enum(['machine', 'ai', 'reviewer']),
})

export const findingSchema = z.object({
  code: z.string().min(1),
  label: z.string().min(1),
  severity: z.enum(['info', 'amber', 'red']),
  confidence: z.number().min(0).max(1),
  leadRefs: z.array(z.string()).optional(),
})

export const triageSchema = z.object({
  level: z.enum(['red', 'amber', 'green', 'unknown']),
  reasonCodes: z.array(z.string()),
  nextStep: z.string().min(1),
})

export const reviewSchema = z.object({
  reviewerName: z.string().nullable(),
  reviewerRegNo: z.string().nullable(),
  reviewedAt: isoDateTime.nullable(),
  decision: z.enum(['verified', 'overridden', 'rejected']).nullable(),
  notes: z.string().nullable(),
})

export const reportPayloadSchema = z
  .object({
    meta: z.object({
      reportId: z.string().min(1),
      kind: z.enum(['consumer', 'clinic', 'lab']),
      language: z.string().min(2),
      generatedAt: isoDateTime,
      status: z.enum(['draft', 'ai_only', 'verified']),
      modelVersion: z.string().min(1),
      coverage: z.enum(['cannot_assess', 'partial', 'full']),
      confidence: z.number().min(0).max(1).nullable(),
      qrToken: z.string().min(1),
    }),
    patient: z.object({
      displayName: z.string(),
      ageYears: z.number().int().min(0).max(130).nullable(),
      sex: z.enum(['female', 'male', 'other', 'unknown']),
      patientRef: z.string().min(1),
      recordedAt: isoDateTime.nullable(),
    }),
    technical: z.object({
      source: z.enum(['raw_signal', 'machine_pdf', 'photo', 'wearable']),
      deviceLabel: z.string().nullable(),
      paperSpeedMmPerSec: z.union([z.literal(25), z.literal(50)]).nullable(),
      gainMmPerMv: z.union([z.literal(10), z.literal(20)]).nullable(),
      leads: z.array(z.string()).min(1),
      samplingHz: z.number().positive().nullable(),
      durationSec: z.number().positive().nullable(),
      filters: z.string().nullable(),
    }),
    measurements: z.array(measurementSchema),
    machineImpression: z
      .object({
        text: z.string().min(1),
        confidence: z.number().min(0).max(1),
        pages: z.array(z.number().int().min(1)),
      })
      .nullable(),
    findings: z.array(findingSchema),
    triage: triageSchema,
    review: reviewSchema.nullable(),
    limitations: z.array(z.string()),
    disclaimers: z.array(z.string()),
  })
  .superRefine((payload, ctx) => {
    if (payload.meta.coverage === 'cannot_assess' && payload.meta.confidence !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['meta', 'confidence'],
        message: 'confidence must be null when coverage is cannot_assess',
      })
    }

    if (payload.meta.status !== 'verified') return
    const review = payload.review
    // An override is still a reviewer-completed report: it carries the
    // reviewer's values, not a second unreviewed draft.
    if (
      !review ||
      review.decision === null ||
      review.decision === 'rejected' ||
      !review.reviewerName ||
      !review.reviewerRegNo ||
      !review.reviewedAt
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['review'],
        message: 'a verified report needs a reviewer name, registration number, and timestamp',
      })
    }
  })

export type ReportPayload = z.infer<typeof reportPayloadSchema>
export type Measurement = z.infer<typeof measurementSchema>
export type Finding = z.infer<typeof findingSchema>
export type TriageLevel = ReportPayload['triage']['level']

/** True only when the payload carries the full reviewer record. */
export function isVerified(payload: ReportPayload): boolean {
  const review = payload.review
  return (
    payload.meta.status === 'verified' &&
    review !== null &&
    (review.decision === 'verified' || review.decision === 'overridden') &&
    Boolean(review.reviewerName) &&
    Boolean(review.reviewerRegNo) &&
    review.reviewedAt !== null
  )
}

export { isoDateTime }
