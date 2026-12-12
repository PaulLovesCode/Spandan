import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { parsePdfReport, type MachineMeasurement, type ParsedMachineReading } from './pdf'
import { buildReportPdf, buildTextPdf, type ReportLayout } from '@/test/fixtures/pdf-reports'

async function parse(layout: ReportLayout): Promise<ParsedMachineReading> {
  const result = await parsePdfReport(await buildReportPdf(layout))
  if (!result.ok) throw new Error(`expected a parse, got ${result.error}`)
  return result.reading
}

function byCode(reading: ParsedMachineReading): Record<string, MachineMeasurement> {
  return Object.fromEntries(
    reading.measurements.map((measurement) => [measurement.code, measurement]),
  )
}

describe('parsePdfReport', () => {
  it('parses the columnar layout and marks every value as machine-sourced', async () => {
    const reading = await parse('columnar')
    const measurements = byCode(reading)

    expect(measurements.hr).toMatchObject({ value: 72, unit: 'bpm', refRange: '60-100' })
    expect(measurements.pr).toMatchObject({ value: 160, unit: 'ms' })
    expect(measurements.qrs).toMatchObject({ value: 88, unit: 'ms' })
    expect(measurements.qt).toMatchObject({ value: 380, unit: 'ms' })
    expect(measurements.qtc_bazett).toMatchObject({ value: 431, unit: 'ms' })
    expect(measurements.axis_p).toMatchObject({ value: 55, unit: 'deg' })
    expect(measurements.axis_qrs).toMatchObject({ value: 40, unit: 'deg' })
    expect(measurements.axis_t).toMatchObject({ value: 36, unit: 'deg' })
    expect(measurements.qtc_fridericia).toBeUndefined()
    expect(reading.measurements.every((measurement) => measurement.source === 'machine')).toBe(true)
    expect(reading.impression).toBe('Sinus rhythm. No acute change.')
    expect(reading.pageCount).toBe(1)
  })

  it('parses two measurements per line, including a negative axis', async () => {
    const reading = await parse('two-column')
    const measurements = byCode(reading)

    expect(measurements.hr?.value).toBe(68)
    expect(measurements.pr?.value).toBe(154)
    expect(measurements.qrs?.value).toBe(92)
    expect(measurements.qt?.value).toBe(396)
    expect(measurements.qtc_fridericia?.value).toBe(418)
    expect(measurements.axis_p?.value).toBe(62)
    expect(measurements.axis_qrs?.value).toBe(-12)
    expect(measurements.axis_t?.value).toBe(44)
    expect(reading.impression).toBe('Sinus rhythm. Borderline findings.')
  })

  it('parses leader-dot rows with title-case labels and parenthesised references', async () => {
    const reading = await parse('leader-dots')
    const measurements = byCode(reading)

    expect(measurements.hr).toMatchObject({ value: 80, unit: 'bpm', refRange: '60-100' })
    expect(measurements.pr).toMatchObject({ value: 148, unit: 'ms', refRange: '120-200' })
    expect(measurements.qrs?.value).toBe(84)
    expect(measurements.qt?.value).toBe(372)
    expect(measurements.qtc_bazett?.value).toBe(425)
    expect(measurements.axis_p?.value).toBe(48)
    expect(measurements.axis_qrs?.value).toBe(55)
    expect(measurements.axis_t?.value).toBe(27)
    expect(reading.impression).toBe('Sinus rhythm. Short PR interval.')
  })

  it('parses a title-case layout with only the Fridericia correction', async () => {
    const reading = await parse('title-case')
    const measurements = byCode(reading)

    expect(measurements.hr?.value).toBe(79)
    expect(measurements.qt?.value).toBe(366)
    expect(measurements.qtc_fridericia?.value).toBe(411)
    expect(measurements.qtc_bazett).toBeUndefined()
    expect(measurements.axis_t?.value).toBe(40)
    expect(reading.impression).toBe('Sinus arrhythmia. Otherwise unremarkable.')
  })

  it('reads measurements split across pages', async () => {
    const reading = await parse('multipage')
    const measurements = byCode(reading)

    expect(reading.pageCount).toBe(2)
    expect(measurements.hr?.value).toBe(66)
    expect(measurements.pr?.value).toBe(170)
    expect(measurements.qrs?.value).toBe(96)
    expect(measurements.qt?.value).toBe(392)
    expect(measurements.qtc_bazett?.value).toBe(428)
    expect(measurements.axis_qrs?.value).toBe(-8)
    expect(reading.impression).toBe('Sinus rhythm. First-degree AV block.')
  })

  it('returns unsupported_layout for a report with no measurement table', async () => {
    const pdf = await buildTextPdf([
      'CLINICAL SUMMARY',
      'Blood pressure 120/80',
      'Follow up in two weeks',
    ])
    await expect(parsePdfReport(pdf)).resolves.toEqual({
      ok: false,
      error: 'unsupported_layout',
    })
  })

  it('never returns a partial parse when fewer than three measurements match', async () => {
    const pdf = await buildTextPdf(['HR 72 BPM', 'PR 160 MS'])
    await expect(parsePdfReport(pdf)).resolves.toEqual({
      ok: false,
      error: 'unsupported_layout',
    })
  })

  it('returns unreadable for bytes that are not a PDF', async () => {
    const bytes = new TextEncoder().encode('this is not a pdf')
    await expect(parsePdfReport(bytes)).resolves.toEqual({ ok: false, error: 'unreadable' })
  })

  it('returns unsupported_layout for a PDF with no text layer', async () => {
    const pdf = await PDFDocument.create()
    pdf.addPage()
    await expect(parsePdfReport(await pdf.save())).resolves.toEqual({
      ok: false,
      error: 'unsupported_layout',
    })
  })

  it('omits a measurement whose value is not numeric', async () => {
    const pdf = await buildTextPdf([
      'HR 72 BPM',
      'PR 160 MS',
      'QRS 88 MS',
      'QT --- MS',
      'IMPRESSION: Sinus rhythm.',
    ])
    const result = await parsePdfReport(pdf)
    if (!result.ok) throw new Error(`expected a parse, got ${result.error}`)

    const measurements = byCode(result.reading)
    expect(measurements.hr?.value).toBe(72)
    expect(measurements.qt).toBeUndefined()
    expect(result.reading.impression).toBe('Sinus rhythm.')
  })

  it('drops a plain QTc instead of asserting a correction formula', async () => {
    const pdf = await buildTextPdf(['HR 72 BPM', 'PR 160 MS', 'QRS 88 MS', 'QTc 430 MS'])
    const result = await parsePdfReport(pdf)
    if (!result.ok) throw new Error(`expected a parse, got ${result.error}`)

    const codes = result.reading.measurements.map((measurement) => measurement.code)
    expect(codes).toEqual(expect.arrayContaining(['hr', 'pr', 'qrs']))
    expect(codes.some((code) => code.startsWith('qtc_'))).toBe(false)
  })
})
