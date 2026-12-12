import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

/**
 * T-010: text-layer parser for machine-emitted ECG reports.
 *
 * PDFs without a text layer (scans) are the OCR path (T-011), so they are not
 * guessed at here. A layout is accepted only when at least three known
 * measurements are found; anything less is `unsupported_layout`, never a
 * partial parse. A measurement printed without a value is omitted, not filled.
 */
const require = createRequire(import.meta.url)
const standardFontDataUrl = `${join(
  dirname(require.resolve('pdfjs-dist/package.json')),
  'standard_fonts',
)}/`

/** Reports are 1-3 pages; cap the walk so an uploaded PDF cannot pin the worker. */
const MAX_PAGES = 20
const MIN_MEASUREMENTS = 3

export type MachineMeasurement = {
  code: string
  label: string
  value: number
  unit: string | null
  refRange: string | null
  source: 'machine'
}

export type ParsedMachineReading = {
  measurements: MachineMeasurement[]
  impression: string | null
  pageCount: number
}

export type PdfReportResult =
  | { ok: true; reading: ParsedMachineReading }
  | { ok: false; error: 'unsupported_layout' | 'unreadable' }

/**
 * Plain `QTc` is deliberately absent: the correction formula is not printed, and
 * the report contract has no formula-neutral code. Emitting `qtc_bazett` would
 * assert a formula the machine never claimed.
 * shortcut: plain QTc is dropped, add a formula-neutral code when the report
 * contract is extended (T-016).
 */
const ALIASES: ReadonlyArray<readonly [code: string, aliases: readonly string[]]> = [
  ['hr', ['HEART RATE', 'VENTRICULAR RATE', 'VENT RATE', 'HR']],
  ['pr', ['P-R INTERVAL', 'PR INTERVAL', 'P-R', 'PR']],
  ['qrs', ['QRS DURATION', 'QRS DUR', 'QRS INTERVAL', 'QRS']],
  ['qt', ['QT INTERVAL', 'QT']],
  ['qtc_bazett', ['QTC BAZETT', 'QTC-B', 'QTCB', 'BAZETT']],
  ['qtc_fridericia', ['QTC FRIDERICIA', 'QTC-F', 'QTCF', 'FRIDERICIA']],
  ['axis_p', ['P-WAVE AXIS', 'P WAVE AXIS', 'P-AXIS', 'P AXIS']],
  ['axis_qrs', ['QRS-AXIS', 'QRS AXIS']],
  ['axis_t', ['T-WAVE AXIS', 'T WAVE AXIS', 'T-AXIS', 'T AXIS']],
]

const MATCHERS = ALIASES.flatMap(([code, aliases]) =>
  aliases.map((alias) => ({
    code,
    label: alias,
    pattern: new RegExp(
      `(?:^|[^A-Z0-9])${escapeRegExp(alias)}[^A-Z0-9+-]*([+-]?)\\s*(\\d+(?:\\.\\d+)?)\\s*([A-Z°]+)?`,
    ),
  })),
).sort((a, b) => b.label.length - a.label.length)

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

const RANGE = /(-?\d+(?:\.\d+)?)\s*[-\u2013]\s*(-?\d+(?:\.\d+)?)/
const IMPRESSION =
  /\b(MACHINE INTERPRETATION|AUTOMATED INTERPRETATION|INTERPRETATION|IMPRESSION|CONCLUSION)\b\s*[:=-]?/i
const STOP =
  /^(BASED ON|END OF|PAGE\b|TECHNICIAN|REPORTED|REVIEWED|VERIFIED|SIGNED|SIGNATURE|CONFIRMED)/

export async function parsePdfReport(data: Uint8Array): Promise<PdfReportResult> {
  const parsed = await readLines(data).catch(() => null)
  if (!parsed) return { ok: false, error: 'unreadable' }
  const { lines, pageCount } = parsed
  if (lines.length === 0) return { ok: false, error: 'unsupported_layout' }

  const measurements = extractMeasurements(lines)
  if (distinctCodes(measurements) < MIN_MEASUREMENTS) {
    return { ok: false, error: 'unsupported_layout' }
  }

  return {
    ok: true,
    reading: { measurements, impression: extractImpression(lines), pageCount },
  }
}

function distinctCodes(measurements: MachineMeasurement[]): number {
  return new Set(measurements.map((measurement) => measurement.code)).size
}

function extractMeasurements(lines: string[]): MachineMeasurement[] {
  const found = new Map<string, MachineMeasurement>()

  for (const text of lines) {
    const upper = text.toUpperCase()
    for (const matcher of MATCHERS) {
      if (found.has(matcher.code)) continue
      const match = matcher.pattern.exec(upper)
      if (!match) continue
      const value = Number(`${match[1]}${match[2]}`)
      if (!Number.isFinite(value)) continue
      const unit = normalizeUnit(match[3])
      const tail = upper.slice(match.index + match[0].length)
      const range = RANGE.exec(tail)
      found.set(matcher.code, {
        code: matcher.code,
        label: matcher.label,
        value,
        unit,
        refRange: range ? `${range[1]}-${range[2]}` : null,
        source: 'machine',
      })
    }
  }

  return [...found.values()]
}

function normalizeUnit(raw: string | undefined): string | null {
  if (!raw) return null
  return UNITS[raw] ?? null
}

function extractImpression(lines: string[]): string | null {
  const index = lines.findIndex((line) => IMPRESSION.test(line))
  if (index === -1) return null

  const parts: string[] = []
  for (let i = index; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    let text = line
    if (i === index) {
      const match = IMPRESSION.exec(line)
      text = match ? line.slice(match.index + match[0].length) : line
    } else if (STOP.test(text.trim().toUpperCase())) {
      break
    }
    parts.push(text.replace(/^[\s:=-]+/, ''))
  }

  const impression = parts.join(' ').replace(/\s+/g, ' ').trim()
  return impression.length > 0 ? impression : null
}

async function readLines(data: Uint8Array): Promise<{ lines: string[]; pageCount: number }> {
  const task = getDocument({
    data,
    standardFontDataUrl,
    useSystemFonts: false,
  })
  try {
    const doc = await task.promise
    const lines: string[] = []
    const pages = Math.min(doc.numPages, MAX_PAGES)
    for (let pageNumber = 1; pageNumber <= pages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      const items: Array<{ str: string; x: number; y: number; width: number }> = []
      for (const raw of content.items) {
        const item = raw as { str?: unknown; transform?: unknown; width?: unknown }
        if (typeof item.str !== 'string' || item.str.trim() === '') continue
        const transform = Array.isArray(item.transform) ? item.transform : []
        items.push({
          str: item.str,
          x: typeof transform[4] === 'number' ? transform[4] : 0,
          y: typeof transform[5] === 'number' ? transform[5] : 0,
          width: typeof item.width === 'number' ? item.width : 0,
        })
      }
      for (const text of groupLines(items)) lines.push(text)
      page.cleanup()
    }
    return { lines, pageCount: doc.numPages }
  } finally {
    await task.destroy()
  }
}

function groupLines(items: Array<{ str: string; x: number; y: number; width: number }>): string[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: string[] = []
  let bucket: typeof items = []
  let baseline = Number.NaN

  const flush = () => {
    if (bucket.length > 0) lines.push(joinItems(bucket))
    bucket = []
  }

  for (const item of sorted) {
    if (bucket.length > 0 && Math.abs(item.y - baseline) > 3) {
      flush()
    }
    if (bucket.length === 0) baseline = item.y
    bucket.push(item)
  }
  flush()
  return lines
}

function joinItems(items: Array<{ str: string; x: number; width: number }>): string {
  const sorted = [...items].sort((a, b) => a.x - b.x)
  let text = ''
  let end = Number.NEGATIVE_INFINITY
  for (const item of sorted) {
    if (text.length > 0 && item.x - end > 1) text += ' '
    text += item.str
    end = item.x + item.width
  }
  return text.replace(/\s+/g, ' ').trim()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
