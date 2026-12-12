import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/**
 * The public provenance page (docs/REPORT_SPEC.md §5) is stateless: the QR
 * token carries only non-clinical facts and is signed with HMAC-SHA256. The
 * page never needs the report payload, so a guessed token cannot disclose
 * anything and an unknown token is a plain 404.
 */
export const provenanceRecordSchema = z
  .object({
    reportId: z.string().min(1),
    issuedAt: z.iso.datetime({ offset: true }),
    status: z.enum(['draft', 'ai_only', 'verified']),
    reviewerName: z.string().min(1).nullable(),
    reviewerRegNo: z.string().min(1).nullable(),
    payloadHash: z.string().regex(/^[0-9a-f]{64}$/),
  })
  // Strict: a token carrying a patient name or a finding is rejected, not shown.
  .strict()
  .superRefine((record, ctx) => {
    if (record.status === 'verified' && (!record.reviewerName || !record.reviewerRegNo)) {
      ctx.addIssue({
        code: 'custom',
        message: 'A verified provenance record needs a reviewer name and registration number.',
        path: ['status'],
      })
    }
  })

export type ProvenanceRecord = z.infer<typeof provenanceRecordSchema>

export function signProvenance(record: ProvenanceRecord, secret: string): string {
  // Fail closed: a short secret makes the public capability guessable.
  if (secret.length < 32) throw new Error('Report token secret must be at least 32 characters.')
  const body = Buffer.from(JSON.stringify(provenanceRecordSchema.parse(record)), 'utf8').toString(
    'base64url',
  )
  const signature = createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${signature}`
}

export function readProvenance(token: string, secret: string): ProvenanceRecord | null {
  if (!secret || token.length > 4096) return null
  const [body, signature, ...rest] = token.split('.')
  if (!body || !signature || rest.length > 0) return null

  const expected = createHmac('sha256', secret).update(body).digest()
  let given: Buffer
  try {
    given = Buffer.from(signature, 'base64url')
  } catch {
    return null
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null

  try {
    const parsed = provenanceRecordSchema.safeParse(
      JSON.parse(Buffer.from(body, 'base64url').toString('utf8')),
    )
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** The string the QR encodes. `origin` is the public base URL of the app. */
export function provenanceUrl(origin: string, token: string): string {
  return new URL(`/v/${encodeURIComponent(token)}`, `${origin.replace(/\/+$/, '')}/`).toString()
}
