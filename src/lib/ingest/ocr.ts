import { z } from 'zod'

/**
 * T-011: Image OCR and structured extraction with double-read cross-check.
 *
 * Verbatim OCR text is always preserved for user confirmation. When a
 * structured extractor (e.g., LLM or rules) disagrees with the number read
 * directly from the OCR text, the value becomes `null` and is flagged
 * `needs_confirmation` — never silently corrected (AGENTS.md §8).
 */

export type OcrProvider = (image: Buffer) => Promise<string>

export type MeasurementCandidate = {
  code: string
  label?: string
  value: number
  unit?: string | null
}

export type ExtractedMeasurement = {
  code: string
  label: string
  value: number | null
  unit: string | null
  source: 'ocr'
  status: 'confirmed' | 'needs_confirmation'
  ocrValue?: number
  extractedValue?: number
  confirmationPrompt?: string
}

export type OcrExtractionResult =
  | {
      ok: true
      verbatimText: string
      measurements: ExtractedMeasurement[]
      impression: string | null
      needsConfirmation: boolean
    }
  | {
      ok: false
      error: 'ocr_unavailable' | 'empty_ocr'
    }

const CandidateSchema = z.object({
  code: z.string().min(1),
  label: z.string().optional(),
  value: z.number().finite(),
  unit: z.string().nullable().optional(),
})

const ALIASES: ReadonlyArray<readonly [code: string, aliases: readonly string[]]> = [
  ['hr', ['HEART RATE', 'VENTRICULAR RATE', 'VENT RATE', 'HR']],
  ['pr', ['P-R INTERVAL', 'PR INTERVAL', 'P-R', 'PR']],
  ['qrs', ['QRS DURATION', 'QRS DUR', 'QRS INTERVAL', 'QRS']],
  ['qt', ['QT INTERVAL', 'QT']],
  ['qtc_bazett', ['QTC BAZETT', 'QTC-B', 'QTCB', 'BAZETT']],
  ['qtc_fridericia', ['QTC FRIDERICIA', 'QTC-F', 'QTCF', 'FRIDERICIA']],
  ['qtc', ['QTC']],
  ['axis_p', ['P-WAVE AXIS', 'P WAVE AXIS', 'P-AXIS', 'P AXIS']],
  ['axis_qrs', ['QRS-AXIS', 'QRS AXIS']],
  ['axis_t', ['T-WAVE AXIS', 'T WAVE AXIS', 'T-AXIS', 'T AXIS']],
]

const UNITS: Record<string, string> = {
  BPM: 'bpm',
  MS: 'ms',
  DEG: 'deg',
  DEGREE: 'deg',
  DEGREES: 'deg',
  '°': 'deg',
  MM: 'mm',
  MV: 'mV',
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const MATCHERS = ALIASES.flatMap(([code, aliases]) =>
  aliases.map((alias) => ({
    code,
    label: alias,
    pattern: new RegExp(
      `(?:^|[^A-Z0-9])${escapeRegExp(alias)}[^A-Z0-9+-]*([+-]?)\\s*(\\d+(?:\\.\\d+)?)\\s*([A-Z°]+)?`,
    ),
  })),
).sort((a, b) => b.label.length - a.label.length)

/**
 * Rules-based extraction from verbatim OCR text into the measurement schema.
 */
export function extractMeasurementsFromText(text: string): MeasurementCandidate[] {
  const upper = text.toUpperCase()
  const found = new Map<string, MeasurementCandidate>()

  for (const matcher of MATCHERS) {
    if (found.has(matcher.code)) continue
    const match = matcher.pattern.exec(upper)
    if (!match) continue
    const sign = match[1] === '-' ? -1 : 1
    const rawNum = Number(match[2])
    if (!Number.isFinite(rawNum)) continue
    const value = sign * rawNum
    const rawUnit = match[3]?.toUpperCase()
    const unit = rawUnit ? (UNITS[rawUnit] ?? rawUnit.toLowerCase()) : null
    found.set(matcher.code, {
      code: matcher.code,
      label: matcher.label,
      value,
      unit,
    })
  }

  return Array.from(found.values())
}

export function extractImpressionFromText(text: string): string | null {
  const match = /(?:^|\n)\s*(?:IMPRESSION|INTERPRETATION|CONCLUSION|SUMMARY)\s*[:\-]\s*([\s\S]+?)(?:\n\s*\n|$)/i.exec(
    text,
  )
  const block = match?.[1]?.trim()
  return block && block.length > 0 ? block : null
}

/**
 * Double-read cross-check: compares structured extraction candidates against
 * numbers parsed directly from the verbatim OCR text. Any disagreement yields
 * `value: null` and `status: 'needs_confirmation'`.
 */
export function crossCheckMeasurements(
  ocrText: string,
  extracted: MeasurementCandidate[],
): ExtractedMeasurement[] {
  const ocrParsed = new Map(extractMeasurementsFromText(ocrText).map((m) => [m.code, m]))
  const results: ExtractedMeasurement[] = []
  const seen = new Set<string>()

  for (const raw of extracted) {
    const parsed = CandidateSchema.safeParse(raw)
    if (!parsed.success) continue
    const candidate = parsed.data
    seen.add(candidate.code)

    const ocrMatch = ocrParsed.get(candidate.code)
    if (ocrMatch && Math.abs(ocrMatch.value - candidate.value) > 0.01) {
      results.push({
        code: candidate.code,
        label: candidate.label ?? ocrMatch.label ?? candidate.code.toUpperCase(),
        value: null,
        unit: candidate.unit ?? ocrMatch.unit ?? null,
        source: 'ocr',
        status: 'needs_confirmation',
        ocrValue: ocrMatch.value,
        extractedValue: candidate.value,
        confirmationPrompt: `OCR read ${candidate.code.toUpperCase()} as ${ocrMatch.value}, but extraction produced ${candidate.value}. Please confirm the correct value.`,
      })
    } else {
      results.push({
        code: candidate.code,
        label: candidate.label ?? ocrMatch?.label ?? candidate.code.toUpperCase(),
        value: candidate.value,
        unit: candidate.unit ?? ocrMatch?.unit ?? null,
        source: 'ocr',
        status: 'confirmed',
      })
    }
  }

  for (const [code, ocrMatch] of ocrParsed) {
    if (seen.has(code)) continue
    results.push({
      code,
      label: ocrMatch.label ?? code.toUpperCase(),
      value: ocrMatch.value,
      unit: ocrMatch.unit ?? null,
      source: 'ocr',
      status: 'confirmed',
    })
  }

  return results
}

export async function extractFromImage(
  image: Buffer,
  ocrProvider: OcrProvider,
  extractor?: (text: string) => Promise<MeasurementCandidate[]>,
): Promise<OcrExtractionResult> {
  let verbatimText: string
  try {
    verbatimText = await ocrProvider(image)
  } catch {
    return { ok: false, error: 'ocr_unavailable' }
  }

  if (!verbatimText || verbatimText.trim().length === 0) {
    return { ok: false, error: 'empty_ocr' }
  }

  const candidates = extractor
    ? await extractor(verbatimText)
    : extractMeasurementsFromText(verbatimText)

  const measurements = crossCheckMeasurements(verbatimText, candidates)
  const impression = extractImpressionFromText(verbatimText)
  const needsConfirmation = measurements.some((m) => m.status === 'needs_confirmation')

  return {
    ok: true,
    verbatimText,
    measurements,
    impression,
    needsConfirmation,
  }
}
