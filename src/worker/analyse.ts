import { StudyStatus } from '@prisma/client'
import { withOrg } from '../lib/scope'
import { writeAudit } from '../lib/audit'
import { getObject } from '../lib/storage'
import { parsePdfReport } from '../lib/ingest/pdf'
import { extractFromImage, type OcrProvider } from '../lib/ingest/ocr'
import { parseSignalFiles } from '../lib/ingest/signal-file'
import { evaluateTriage } from '../lib/triage/engine'
import type { QualityReport } from '../lib/quality/assess'
import { deliverStudyWebhook } from '../lib/webhook'

export type StudyFileRecord = {
  id: string
  mime: string
  storageKey: string
  originalName?: string | null
}

export type EcgServiceResponse = {
  status: 'analysed' | 'cannot_assess'
  measurements: Record<string, number | null>
  axes?: Record<string, number | null>
  stByLead?: Record<string, number>
  findings: { code: string; label: string; confidence: number; leadRefs?: string[] }[]
  confidence?: number
  model: { name: string; version: string }
  reasons?: string[]
}

export type AnalyseDeps = {
  loadFile?: (storageKey: string) => Promise<Buffer>
  ocrProvider?: OcrProvider
  callEcgService?: (signal: unknown) => Promise<EcgServiceResponse>
}

const defaultOcrProvider: OcrProvider = async () => {
  throw new Error('OCR provider not configured')
}

async function defaultCallEcgService(signal: unknown): Promise<EcgServiceResponse> {
  const baseUrl = process.env.ECG_SERVICE_URL ?? 'http://127.0.0.1:8000'
  const res = await fetch(`${baseUrl}/analyse`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(signal),
  })
  if (!res.ok) {
    throw new Error(`ECG service returned ${res.status}`)
  }
  return (await res.json()) as EcgServiceResponse
}

function isSignalFile(file: StudyFileRecord): boolean {
  const name = (file.originalName ?? file.storageKey).toLowerCase()
  return (
    name.endsWith('.hea') ||
    name.endsWith('.dat') ||
    name.endsWith('.csv') ||
    file.mime === 'text/csv'
  )
}

/**
 * Runs the end-to-end analysis pipeline for a QUALITY_CHECKED study:
 * 1. Parse PDF / OCR image / signal files
 * 2. Call Python ECG service for signal studies
 * 3. Run triage rules
 * 4. Persist AnalysisRun + update study status to ANALYSED + audit
 * 5. Deliver `study.analysed` webhook
 */
export async function analyseStudy(
  orgId: string,
  studyId: string,
  files: StudyFileRecord[],
  qualityReport: QualityReport,
  deps: AnalyseDeps = {},
): Promise<{ analysisRunId: string; triageLevel: string }> {
  const loadFile = deps.loadFile ?? getObject
  const ocrProvider = deps.ocrProvider ?? defaultOcrProvider
  const callEcgService = deps.callEcgService ?? defaultCallEcgService

  const primary = files[0]
  if (!primary) throw new Error('Study has no stored file')

  let status: 'analysed' | 'cannot_assess' = 'cannot_assess'
  let measurements: Record<string, number | null> = {}
  let findings: { code: string; confidence: number }[] = []
  let stByLead: Record<string, number> = {}
  let modelVersion = 'ingest-rules@0.1.0'
  let reasons: string[] = []
  let verbatimText: string | undefined
  let needsConfirmation = false

  if (isSignalFile(primary)) {
    const loaded = await Promise.all(
      files.map(async (f) => ({
        name: f.originalName ?? f.storageKey,
        bytes: await loadFile(f.storageKey),
      })),
    )
    const parsed = parseSignalFiles(loaded, { samplingRateHz: 500 })
    if (parsed.ok) {
      const svc = await callEcgService(parsed.signal)
      status = svc.status
      measurements = svc.measurements
      findings = svc.findings.map((f) => ({ code: f.code, confidence: f.confidence }))
      stByLead = svc.stByLead ?? {}
      modelVersion = `${svc.model.name}@${svc.model.version}`
      reasons = svc.reasons ?? []
    } else {
      status = 'cannot_assess'
      reasons = [parsed.error.code]
    }
  } else if (primary.mime === 'application/pdf') {
    const buf = await loadFile(primary.storageKey)
    const pdf = await parsePdfReport(buf)
    if (pdf.ok) {
      status = 'analysed'
      measurements = Object.fromEntries(pdf.reading.measurements.map((m) => [m.code, m.value]))
      modelVersion = 'pdf-ingest@0.1.0'
    } else {
      status = 'cannot_assess'
      reasons = [pdf.error]
    }
  } else {
    const buf = await loadFile(primary.storageKey)
    const ocr = await extractFromImage(buf, ocrProvider)
    if (ocr.ok) {
      verbatimText = ocr.verbatimText
      needsConfirmation = ocr.needsConfirmation
      status = ocr.needsConfirmation ? 'cannot_assess' : 'analysed'
      measurements = Object.fromEntries(ocr.measurements.map((m) => [m.code, m.value]))
      modelVersion = 'ocr-ingest@0.1.0'
      if (ocr.needsConfirmation) reasons = ['ocr_needs_confirmation']
    } else {
      status = 'cannot_assess'
      reasons = [ocr.error]
    }
  }

  const qualityScore = qualityReport.verdict === 'retake' ? 0 : null
  const triage = evaluateTriage({
    status,
    measurements,
    findings,
    stByLead,
    qualityScore,
  })

  const output = {
    status,
    measurements,
    findings,
    stByLead,
    triage,
    reasons,
    needsConfirmation,
    ...(verbatimText ? { verbatimText } : {}),
  }

  const run = await withOrg(orgId, async (tx) => {
    const created = await tx.analysisRun.create({
      data: {
        orgId,
        studyId,
        modelVersion,
        output,
      },
    })
    await tx.ecgStudy.update({
      where: { id: studyId },
      data: { status: StudyStatus.ANALYSED },
    })
    await writeAudit(
      tx,
      { orgId, userId: null },
      {
        action: 'study.analysed',
        targetType: 'study',
        targetId: studyId,
        meta: {
          analysisRunId: created.id,
          triageLevel: triage.level,
          ruleVersion: triage.ruleVersion,
          modelVersion,
        },
      },
    )
    return created
  })

  await deliverStudyWebhook(orgId, 'study.analysed', studyId, {
    analysisRunId: run.id,
    triageLevel: triage.level,
  })

  return { analysisRunId: run.id, triageLevel: triage.level }
}
