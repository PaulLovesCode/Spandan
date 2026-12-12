import { createHash } from 'node:crypto'
import type {
  InputType,
  Prisma,
  ReportStatus,
  Sex,
  StudyStatus,
  TriageSeverity,
} from '@prisma/client'
import { prisma } from '@/lib/db'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'
import { detectFile } from '@/lib/ingest/magic'
import { MAX_UPLOAD_BYTES, prepareUpload, UploadError } from '@/lib/ingest/prepare'
import { newStorageKey, putObject } from '@/lib/storage'
import { enqueueQuality } from '@/lib/queue'
import type { ApiIdentity } from './keys'

export type StudyErrorCode =
  | 'invalid'
  | 'file_required'
  | 'file_too_large'
  | 'unsupported_format'
  | 'encrypted_pdf'
  | 'invalid_pdf'
  | 'storage_unavailable'
  | 'idempotency_required'
  | 'idempotency_conflict'
  | 'idempotency_in_progress'

export class ApiStudyError extends Error {
  constructor(
    readonly code: StudyErrorCode,
    readonly status: number,
  ) {
    super(code)
    this.name = 'ApiStudyError'
  }
}

export type StudyInput = {
  bytes: Uint8Array
  patientRef: string
  patientName: string
  ageYears: number | null
  sex: string
  consentVersion: string
}

export type StudyRepresentation = {
  id: string
  status: string
  inputType: string
  quality: unknown
  createdAt: string
  report: { status: string; triageLevel: string } | null
}

export type StudyResponse = { data: StudyRepresentation }

export type SubmitResult = { status: number; body: StudyResponse; replayed: boolean }

/** Test seam only: uploads and queueing are stubbed so DB tests need no S3. */
export type StudyDeps = {
  store?: (key: string, body: Buffer, mime: string) => Promise<void>
  enqueue?: (job: { studyId: string; orgId: string }) => Promise<void>
}

const IDEMPOTENCY = /^[A-Za-z0-9._:-]{8,128}$/
const PATIENT_REF = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/
const SEX: Record<string, Sex> = {
  female: 'FEMALE',
  male: 'MALE',
  other: 'OTHER',
  unknown: 'UNKNOWN',
}

function cleanText(value: string, min: number, max: number): string | null {
  const trimmed = value.trim()
  if (trimmed.length < min || trimmed.length > max) return null
  for (const char of trimmed) {
    const code = char.codePointAt(0) ?? 0
    if (code < 32 || code === 127) return null
  }
  return trimmed
}

type CleanStudyInput = Omit<StudyInput, 'sex'> & { sex: Sex }

function validate(input: StudyInput): CleanStudyInput {
  if (input.bytes.byteLength === 0) throw new ApiStudyError('file_required', 400)
  if (input.bytes.byteLength > MAX_UPLOAD_BYTES) throw new ApiStudyError('file_too_large', 413)

  const patientRef = input.patientRef.trim()
  const patientName = cleanText(input.patientName, 2, 120)
  const sex = SEX[input.sex.trim().toLowerCase()]
  const consentVersion = cleanText(input.consentVersion, 1, 20)
  const age = input.ageYears

  if (!PATIENT_REF.test(patientRef) || !patientName || !sex || !consentVersion) {
    throw new ApiStudyError('invalid', 400)
  }
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130)) {
    throw new ApiStudyError('invalid', 400)
  }

  return { bytes: input.bytes, patientRef, patientName, ageYears: age, sex, consentVersion }
}

function inputTypeFor(mime: string): InputType {
  return mime === 'application/pdf' ? 'PDF' : 'IMAGE'
}

function requestHash(input: StudyInput): string {
  const file = createHash('sha256').update(input.bytes).digest('hex')
  return createHash('sha256')
    .update(
      JSON.stringify({
        file,
        patientRef: input.patientRef.trim(),
        patientName: input.patientName.trim(),
        ageYears: input.ageYears,
        sex: input.sex.trim().toLowerCase(),
        consentVersion: input.consentVersion.trim(),
      }),
    )
    .digest('hex')
}

type Claim = { replay: StudyResponse } | { recordId: string }

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
  )
}

async function claimIdempotency(orgId: string, key: string, hash: string): Promise<Claim> {
  try {
    const record = await prisma.idempotencyRecord.create({
      data: { orgId, key, requestHash: hash, responseStatus: 0 },
      select: { id: true },
    })
    return { recordId: record.id }
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
  }

  const existing = await prisma.idempotencyRecord.findUnique({
    where: { orgId_key: { orgId, key } },
  })
  if (!existing || existing.requestHash !== hash) {
    throw new ApiStudyError('idempotency_conflict', 409)
  }
  if (existing.responseStatus === 0 || existing.responseBody === null) {
    throw new ApiStudyError('idempotency_in_progress', 409)
  }
  return { replay: existing.responseBody as unknown as StudyResponse }
}

function represent(
  study: {
    id: string
    status: StudyStatus
    inputType: InputType
    quality: Prisma.JsonValue | null
    createdAt: Date
  },
  report: { status: ReportStatus; triageLevel: TriageSeverity } | null,
): StudyRepresentation {
  return {
    id: study.id,
    status: study.status.toLowerCase(),
    inputType: study.inputType.toLowerCase(),
    quality: study.quality ?? null,
    createdAt: study.createdAt.toISOString(),
    report: report
      ? { status: report.status.toLowerCase(), triageLevel: report.triageLevel.toLowerCase() }
      : null,
  }
}

/**
 * Creates one study for a lab submission. The Idempotency-Key row is claimed
 * before any file is stored, so a concurrent replay either reads the finished
 * response or is told to retry; it never creates a second study.
 */
export async function submitStudy(
  identity: ApiIdentity,
  idempotencyKey: string,
  input: StudyInput,
  requestId: string,
  deps: StudyDeps = {},
): Promise<SubmitResult> {
  if (!IDEMPOTENCY.test(idempotencyKey)) throw new ApiStudyError('idempotency_required', 400)
  const clean = validate(input)
  const hash = requestHash(clean)

  const claim = await claimIdempotency(identity.orgId, idempotencyKey, hash)
  if ('replay' in claim) return { status: 201, body: claim.replay, replayed: true }

  try {
    const detected = detectFile(clean.bytes)
    if (!detected) throw new ApiStudyError('unsupported_format', 415)

    const prepared = await prepareUpload(detected, clean.bytes).catch((error: unknown) => {
      throw error instanceof UploadError ? new ApiStudyError(error.code, 422) : error
    })

    const storageKey = newStorageKey(prepared.extension)
    try {
      await (deps.store ?? putObject)(storageKey, prepared.body, prepared.mime)
    } catch {
      throw new ApiStudyError('storage_unavailable', 503)
    }

    const study = await withOrg(identity.orgId, async (tx) => {
      // shortcut: no unique index on (orgId, externalRef), so two concurrent
      // first submissions for one ref can create two patient rows. Add the
      // index when patient merge tooling exists.
      const existing = await tx.patient.findFirst({
        where: { orgId: identity.orgId, externalRef: clean.patientRef },
        select: { id: true },
      })
      const patient =
        existing ??
        (await tx.patient.create({
          data: {
            orgId: identity.orgId,
            fullName: clean.patientName,
            externalRef: clean.patientRef,
            ageYears: clean.ageYears,
            sex: clean.sex,
          },
          select: { id: true },
        }))

      const consent = await tx.consent.create({
        data: {
          orgId: identity.orgId,
          patientId: patient.id,
          purpose: 'ANALYSIS',
          version: clean.consentVersion.trim(),
          // The lab attests consent; the evidence names the key and request so
          // the claim is traceable (docs/COMPLIANCE.md).
          evidence: { source: 'lab_api', apiKeyId: identity.keyId, requestId },
        },
      })

      const created = await tx.ecgStudy.create({
        data: {
          orgId: identity.orgId,
          patientId: patient.id,
          consentId: consent.id,
          inputType: inputTypeFor(prepared.mime),
        },
      })
      await tx.ecgFile.create({
        data: {
          orgId: identity.orgId,
          studyId: created.id,
          storageKey,
          mime: prepared.mime,
          bytes: prepared.body.byteLength,
          sha256: prepared.sha256,
        },
      })
      await writeAudit(
        tx,
        { orgId: identity.orgId, userId: null },
        {
          action: 'study.create',
          targetType: 'study',
          targetId: created.id,
          meta: {
            inputType: created.inputType,
            bytes: prepared.body.byteLength,
            apiKeyId: identity.keyId,
            requestId,
          },
        },
      )
      return created
    })

    const body: StudyResponse = { data: represent(study, null) }
    await prisma.idempotencyRecord.update({
      where: { id: claim.recordId },
      data: { responseStatus: 201, responseBody: body as unknown as Prisma.InputJsonValue },
    })

    try {
      await (deps.enqueue ?? enqueueQuality)({ studyId: study.id, orgId: identity.orgId })
    } catch {
      console.error('[queue] could not enqueue study', study.id)
    }

    return { status: 201, body, replayed: false }
  } catch (error) {
    // Failed attempts must not pin the key forever.
    await prisma.idempotencyRecord.delete({ where: { id: claim.recordId } }).catch(() => undefined)
    throw error
  }
}

/** Returns null both for a missing study and for another tenant's study. */
export async function getStudyForApi(
  orgId: string,
  studyId: string,
  apiKeyId: string,
  requestId: string,
): Promise<StudyRepresentation | null> {
  return withOrg(orgId, async (tx) => {
    const study = await tx.ecgStudy.findFirst({
      where: { id: studyId, orgId },
      include: {
        reports: {
          select: { status: true, triageLevel: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })
    if (!study) return null

    await writeAudit(
      tx,
      { orgId, userId: null },
      {
        action: 'study.read',
        targetType: 'study',
        targetId: studyId,
        meta: { apiKeyId, requestId },
      },
    )
    return represent(study, study.reports[0] ?? null)
  })
}
