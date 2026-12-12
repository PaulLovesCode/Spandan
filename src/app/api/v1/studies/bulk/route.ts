import { NextResponse } from 'next/server'
import { authenticateApiKey } from '@/lib/api/keys'
import { apiError, apiHeaders, requestIdFrom } from '@/lib/api/http'
import { checkRateLimit, rateLimitHeaders } from '@/lib/api/rate-limit'
import { submitStudy } from '@/lib/api/studies'
import {
  extractZipEntries,
  formatBulkFailuresCsv,
  processBulkFiles,
  type BulkInputFile,
} from '@/lib/ingest/bulk'
import { MAX_UPLOAD_BYTES } from '@/lib/ingest/prepare'

function text(form: FormData, field: string): string {
  const value = form.get(field)
  return typeof value === 'string' ? value : ''
}

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = requestIdFrom(request)
  const auth = await authenticateApiKey(request, 'studies:write')
  if (!auth.ok) return apiError(auth.status, auth.code, requestId)

  const rate = checkRateLimit(`api:${auth.identity.keyId}`)
  const rlHeaders = rateLimitHeaders(rate)
  if (!rate.allowed) return apiError(429, 'rate_limited', requestId, rlHeaders)

  const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? ''
  if (!idempotencyKey) return apiError(400, 'idempotency_required', requestId, rlHeaders)

  const form = await request.formData().catch(() => null)
  if (!form) return apiError(400, 'invalid', requestId, rlHeaders)

  const rawFiles = form
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File)
  const singleFile = form.get('file')
  if (rawFiles.length === 0 && singleFile instanceof File) {
    rawFiles.push(singleFile)
  }
  if (rawFiles.length === 0) return apiError(400, 'file_required', requestId, rlHeaders)

  const inputFiles: BulkInputFile[] = []
  try {
    for (const file of rawFiles) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return apiError(413, 'file_too_large', requestId, rlHeaders)
      }
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (
        file.name.toLowerCase().endsWith('.zip') ||
        file.type === 'application/zip' ||
        file.type === 'application/x-zip-compressed'
      ) {
        inputFiles.push(...extractZipEntries(bytes))
      } else {
        inputFiles.push({ filename: file.name || 'upload', bytes })
      }
    }
  } catch {
    return apiError(400, 'invalid', requestId, rlHeaders)
  }

  if (inputFiles.length === 0) return apiError(400, 'file_required', requestId, rlHeaders)

  const patientRefPrefix = text(form, 'patientRef') || 'bulk'
  const patientName = text(form, 'patientName')
  const consentVersion = text(form, 'consentVersion')
  const sex = text(form, 'sex')
  const ageRaw = text(form, 'ageYears').trim()
  const ageYears = ageRaw === '' ? null : Number(ageRaw)
  if (ageYears !== null && (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > 130)) {
    return apiError(400, 'invalid', requestId, rlHeaders)
  }

  const result = await processBulkFiles(inputFiles, async (file, index) => {
    const res = await submitStudy(
      auth.identity,
      `${idempotencyKey}:${index}`,
      {
        bytes: file.bytes,
        patientRef: `${patientRefPrefix}-${index + 1}`,
        patientName,
        ageYears,
        sex,
        consentVersion,
      },
      `${requestId}-${index}`,
    )
    const body = res.body as { data?: { id?: string } }
    return { studyId: body.data?.id ?? '' }
  })

  return NextResponse.json(
    {
      data: {
        ...result,
        failuresCsv: result.failed > 0 ? formatBulkFailuresCsv(result.rows) : null,
      },
    },
    { status: result.failed > 0 && result.succeeded > 0 ? 207 : 200, headers: apiHeaders(requestId, rlHeaders) },
  )
}
