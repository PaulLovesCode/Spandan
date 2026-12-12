import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'

describe('parseCsv', () => {
  it('parses a header row and one sample per line', () => {
    const result = parseCsv('I,II\n0.1,0.2\n0.3,0.4\n', 500)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.signal.leads).toEqual(['I', 'II'])
    expect(result.signal.samples[0]).toEqual([0.1, 0.3])
    expect(result.signal.samples[1]).toEqual([0.2, 0.4])
    expect(result.signal.durationSeconds).toBeCloseTo(2 / 500)
  })

  it('tolerates a BOM, CRLF endings, and a trailing blank line', () => {
    const result = parseCsv('\uFEFFI,II\r\n1,2\r\n3,4\r\n', 250)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.signal.samples[0]).toEqual([1, 3])
  })

  it('rejects a time column', () => {
    const result = parseCsv('time,I\n0,0.1\n', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('unsupported_format')
  })

  it('rejects duplicate lead names', () => {
    const result = parseCsv('I,I\n0.1,0.2\n', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_csv')
  })

  it('rejects an empty header', () => {
    const result = parseCsv('', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_csv')
  })

  it('rejects a header with no samples', () => {
    const result = parseCsv('I,II\n', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_csv')
  })

  it('rejects a row with the wrong column count and reports the line', () => {
    const result = parseCsv('I,II\n0.1,0.2\n0.3\n', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('malformed_csv')
      expect(result.error.line).toBe(3)
    }
  })

  it('rejects a non-numeric value and names the lead', () => {
    const result = parseCsv('I,II\n0.1,abc\n', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('malformed_csv')
      expect(result.error.field).toBe('II')
    }
  })

  it('rejects a blank line inside the data', () => {
    const result = parseCsv('I\n0.1\n\n0.3\n', 500)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_csv')
  })

  it('rejects a non-positive sampling rate', () => {
    const result = parseCsv('I\n0.1\n', 0)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.field).toBe('samplingRateHz')
  })
})
