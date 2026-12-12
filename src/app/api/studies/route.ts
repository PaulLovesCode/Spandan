import { NextResponse } from 'next/server'
import { getAuthContext } from '@/lib/session'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'
import { detectFile } from '@/lib/ingest/magic'
import { MAX_UPLOAD_BYTES, prepareUpload, UploadError } from '@/lib/ingest/prepare'
import { newStorageKey, putObject } from '@/lib/storage'
import { enqueueQuality } from '@/lib/queue'
import type { InputType } from '@prisma/client'

const MESSAGES: Record<string, string> = {
  unauthorised: 'Sign in to upload a report.',
  file_required: 'Choose a PDF or a photo of the ECG report.',
  file_too_large: 'That file is too large. The limit is 20 MB.',
  unsupported_format: 'That file is not a PDF, JPEG, PNG, WebP, or TIFF.',
  encrypted_pdf: 'That PDF is password-protected. Remove the password and upload it again.',
  invalid_pdf: 'That PDF could not be read. Save it again and upload the new file.',
  consent_missing: 'Give analysis consent before uploading a report.',
  workspace_incomplete: 'Your workspace is not ready. Sign out and in again.',
}

function fail(status: number, code: string) {
  return NextResponse.json(
    { error: { code, message: MESSAGES[code] ?? 'Upload failed.' } },
    { status },
  )
}

function inputTypeFor(mime: string): InputType {
  return mime === 'application/pdf' ? 'PDF' : 'IMAGE'
}

// shortcut: consumer uploads only; lab bulk upload arrives with T-007/T-008.
export async function POST(request: Request): Promise<NextResponse> {
  const ctx = await getAuthContext()
  if (!ctx) return fail(401, 'unauthorised')
  if (ctx.role !== 'CONSUMER') return fail(403, 'workspace_incomplete')

  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File)) return fail(400, 'file_required')
  if (file.size > MAX_UPLOAD_BYTES) return fail(413, 'file_too_large')

  const raw = new Uint8Array(await file.arrayBuffer())
  const detected = detectFile(raw)
  if (!detected) return fail(415, 'unsupported_format')

  const ready = await withOrg(ctx.orgId, async (tx) => {
    const consent = await tx.consent.findFirst({
      where: {
        orgId: ctx.orgId,
        subjectUserId: ctx.user.id,
        purpose: 'ANALYSIS',
        withdrawnAt: null,
      },
      orderBy: { grantedAt: 'desc' },
    })
    const patient = await tx.patient.findFirst({ where: { orgId: ctx.orgId } })
    return consent && patient ? { consent, patient } : null
  })
  if (!ready) return fail(409, 'consent_missing')

  const prepared = await prepareUpload(detected, raw).catch((error: unknown) =>
    error instanceof UploadError ? error : null,
  )
  if (prepared instanceof UploadError) return fail(422, prepared.code)
  if (!prepared) return fail(415, 'unsupported_format')

  const key = newStorageKey(prepared.extension)
  try {
    await putObject(key, prepared.body, prepared.mime)
  } catch {
    console.error('[storage] upload failed')
    return fail(503, 'workspace_incomplete')
  }

  const study = await withOrg(ctx.orgId, async (tx) => {
    const study = await tx.ecgStudy.create({
      data: {
        orgId: ctx.orgId,
        patientId: ready.patient.id,
        consentId: ready.consent.id,
        inputType: inputTypeFor(prepared.mime),
      },
    })
    await tx.ecgFile.create({
      data: {
        orgId: ctx.orgId,
        studyId: study.id,
        storageKey: key,
        mime: prepared.mime,
        bytes: prepared.body.byteLength,
        sha256: prepared.sha256,
      },
    })
    await writeAudit(
      tx,
      { orgId: ctx.orgId, userId: ctx.user.id },
      {
        action: 'study.create',
        targetType: 'study',
        targetId: study.id,
        meta: { inputType: study.inputType, bytes: prepared.body.byteLength },
      },
    )
    return study
  })

  // pg-boss cannot join the Prisma transaction, so this is sent after commit.
  // If it fails the study stays UPLOADED with no job; the retry window is
  // covered by the worker's retry, not by a re-enqueue yet.
  // shortcut: enqueue-after-commit without an outbox, add one if stranded
  // studies are ever observed.
  try {
    await enqueueQuality({ studyId: study.id, orgId: ctx.orgId })
  } catch {
    console.error('[queue] could not enqueue study', study.id)
  }

  // shortcut: a DB failure after put leaves an orphan object; add an object
  // sweeper when the worker has storage maintenance (T-008 follow-up).
  return NextResponse.json({ studyId: study.id }, { status: 201 })
}
