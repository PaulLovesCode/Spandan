import { NextResponse } from 'next/server'
import { authenticateApiKey } from '@/lib/api/keys'
import { apiError, apiHeaders, requestIdFrom } from '@/lib/api/http'
import { ApiStudyError, submitStudy } from '@/lib/api/studies'
import { MAX_UPLOAD_BYTES } from '@/lib/ingest/prepare'

function text(form: FormData, field: string): string {
  const value = form.get(field)
  return typeof value === 'string' ? value : ''
}

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = requestIdFrom(request)
  const auth = await authenticateApiKey(request, 'studies:write')
  if (!auth.ok) return apiError(auth.status, auth.code, requestId)

  const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? ''
  if (!idempotencyKey) return apiError(400, 'idempotency_required', requestId)

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!form || !(file instanceof File)) return apiError(400, 'file_required', requestId)
  if (file.size > MAX_UPLOAD_BYTES) return apiError(413, 'file_too_large', requestId)

  const ageRaw = text(form, 'ageYears').trim()
  const ageYears = ageRaw === '' ? null : Number(ageRaw)
  if (ageYears !== null && (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > 130)) {
    return apiError(400, 'invalid', requestId)
  }

  try {
    const result = await submitStudy(
      auth.identity,
      idempotencyKey,
      {
        bytes: new Uint8Array(await file.arrayBuffer()),
        patientRef: text(form, 'patientRef'),
        patientName: text(form, 'patientName'),
        ageYears,
        sex: text(form, 'sex'),
        consentVersion: text(form, 'consentVersion'),
      },
      requestId,
    )
    return NextResponse.json(result.body, {
      status: result.status,
      headers: apiHeaders(requestId, result.replayed ? { 'idempotent-replayed': 'true' } : {}),
    })
  } catch (error) {
    if (error instanceof ApiStudyError) return apiError(error.status, error.code, requestId)
    console.error('[api] study submission failed', requestId)
    return apiError(500, 'internal_error', requestId)
  }
}
