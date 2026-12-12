import { createHash } from 'node:crypto'
import type { ReportPayload } from './payload'

/** Stable JSON: object keys sorted, so the fingerprint does not depend on insertion order. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
    )
  }
  return value
}

/**
 * The fingerprint shown on the public provenance page. It proves the report
 * payload has not changed since the QR token was signed (docs/REPORT_SPEC.md §5).
 * The QR token itself is excluded: it is issued after the fingerprint and is
 * signed separately, so reissuing a link does not change the clinical hash.
 */
export function payloadHash(payload: ReportPayload): string {
  const meta = { ...payload.meta, qrToken: '' }
  return createHash('sha256')
    .update(JSON.stringify(canonical({ ...payload, meta })))
    .digest('hex')
}
