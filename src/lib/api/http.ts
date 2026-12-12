import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Echoed by the client or generated; never contains PHI. */
export function requestIdFrom(request: Request): string {
  const supplied = request.headers.get('x-request-id')?.trim()
  return supplied && supplied.length <= 64 ? supplied : randomUUID()
}

const MESSAGES: Record<string, string> = {
  unauthorised: 'Send a valid API key in the Authorization header.',
  insufficient_scope: 'This key is not allowed to perform that action.',
  idempotency_required: 'Send an Idempotency-Key header on every POST.',
  idempotency_conflict:
    'That Idempotency-Key was already used with a different request. Use a new key.',
  idempotency_in_progress: 'That Idempotency-Key is still being processed. Retry shortly.',
  file_required: 'Attach one ECG file in the "file" field.',
  file_too_large: 'That file is too large. The limit is 20 MB.',
  unsupported_format: 'That file is not a PDF, JPEG, PNG, WebP, or TIFF.',
  encrypted_pdf: 'That PDF is password-protected. Remove the password and upload it again.',
  invalid_pdf: 'That PDF could not be read. Save it again and upload the new file.',
  invalid: 'Check the submitted fields.',
  not_found: 'That study is not available.',
  storage_unavailable: 'File storage is unavailable. Retry shortly.',
  internal_error: 'The request failed. Retry, then contact support with the request id.',
}

export function apiError(status: number, code: string, requestId: string): NextResponse {
  return NextResponse.json(
    { error: { code, message: MESSAGES[code] ?? 'Request failed.' } },
    { status, headers: { 'x-request-id': requestId } },
  )
}

export function apiHeaders(requestId: string, extra: Record<string, string> = {}) {
  return { 'x-request-id': requestId, ...extra }
}
