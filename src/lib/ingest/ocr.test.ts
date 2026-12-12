import { describe, expect, it } from 'vitest'
import {
  crossCheckMeasurements,
  extractFromImage,
  extractMeasurementsFromText,
} from './ocr'

describe('T-011 Image OCR and structured extraction', () => {
  it('sets value to null and returns confirmation prompt when OCR and extraction disagree', () => {
    const ocrText = 'HR 72 bpm\nQTc 470 ms\nQRS 90 ms'
    const extracted = [
      { code: 'hr', value: 72, unit: 'bpm' },
      { code: 'qtc', value: 410, unit: 'ms' },
      { code: 'qrs', value: 90, unit: 'ms' },
    ]

    const result = crossCheckMeasurements(ocrText, extracted)
    const qtc = result.find((m) => m.code === 'qtc')

    expect(qtc).toBeDefined()
    expect(qtc?.value).toBeNull()
    expect(qtc?.status).toBe('needs_confirmation')
    expect(qtc?.ocrValue).toBe(470)
    expect(qtc?.extractedValue).toBe(410)
    expect(qtc?.confirmationPrompt).toContain('470')
    expect(qtc?.confirmationPrompt).toContain('410')
    expect(qtc?.source).toBe('ocr')

    const hr = result.find((m) => m.code === 'hr')
    expect(hr?.value).toBe(72)
    expect(hr?.status).toBe('confirmed')
    expect(hr?.source).toBe('ocr')
  })

  it('extracts measurements and impression from verbatim OCR text', async () => {
    const ocrText = [
      'HEART RATE: 84 bpm',
      'PR INTERVAL: 162 ms',
      'QRS DURATION: 88 ms',
      'QTc: 430 ms',
      'QRS AXIS: -15 deg',
      'IMPRESSION: Sinus rhythm.',
    ].join('\n')

    const res = await extractFromImage(Buffer.from('fake-img'), async () => ocrText)
    expect(res.ok).toBe(true)
    if (!res.ok) return

    expect(res.verbatimText).toBe(ocrText)
    expect(res.needsConfirmation).toBe(false)
    expect(res.impression).toBe('Sinus rhythm.')
    expect(res.measurements.every((m) => m.source === 'ocr')).toBe(true)

    const byCode = Object.fromEntries(res.measurements.map((m) => [m.code, m.value]))
    expect(byCode).toEqual({
      hr: 84,
      pr: 162,
      qrs: 88,
      qtc: 430,
      axis_qrs: -15,
    })
  })

  it('flags needsConfirmation in extractFromImage when custom extractor disagrees', async () => {
    const res = await extractFromImage(
      Buffer.from('fake-img'),
      async () => 'QTc 470 ms',
      async () => [{ code: 'qtc', value: 410, unit: 'ms' }],
    )
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.needsConfirmation).toBe(true)
    expect(res.measurements[0]?.value).toBeNull()
    expect(res.measurements[0]?.source).toBe('ocr')
  })

  it('returns empty_ocr when OCR returns blank text', async () => {
    const res = await extractFromImage(Buffer.from('blank'), async () => '   \n ')
    expect(res).toEqual({ ok: false, error: 'empty_ocr' })
  })

  it('returns ocr_unavailable when OCR provider throws', async () => {
    const res = await extractFromImage(Buffer.from('err'), async () => {
      throw new Error('tesseract missing')
    })
    expect(res).toEqual({ ok: false, error: 'ocr_unavailable' })
  })

  it('extractMeasurementsFromText ignores non-numeric values', () => {
    const found = extractMeasurementsFromText('HR: --- bpm\nPR: 150 ms')
    expect(found).toHaveLength(1)
    expect(found[0]?.code).toBe('pr')
    expect(found[0]?.value).toBe(150)
  })
})
