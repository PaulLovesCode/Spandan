import { describe, expect, it } from 'vitest'
import { parseWfdb } from './wfdb'

/** Builds a format-16 record: interleaved little-endian int16 samples. */
function buildRecord(leads: string[], samples: number[][]): Uint8Array {
  const leadCount = leads.length
  const sampleCount = samples[0]?.length ?? 0
  const bytes = new Uint8Array(leadCount * sampleCount * 2)
  const view = new DataView(bytes.buffer)
  let offset = 0
  for (let sample = 0; sample < sampleCount; sample += 1) {
    for (let lead = 0; lead < leadCount; lead += 1) {
      view.setInt16(offset, samples[lead]?.[sample] ?? 0, true)
      offset += 2
    }
  }
  return bytes
}

function header(leads: string[], sampleCount: number, gains = leads.map(() => 1000)): string {
  const lines = [`sample 2 500 ${sampleCount}`]
  leads.forEach((lead, index) => {
    // file format gain(baseline)/units adcres adczero initvalue checksum blocksize lead
    lines.push(`sample.dat 16 ${gains[index]}(0)/mV 16 0 0 0 0 ${lead}`)
  })
  return `${lines.join('\n')}\n`
}

describe('parseWfdb', () => {
  it('decodes a two-lead record in mV', () => {
    const leads = ['I', 'II']
    const samples = [
      [1000, -500, 0, 250],
      [0, 1000, 2000, -1000],
    ]
    const result = parseWfdb(header(leads, 4), buildRecord(leads, samples))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.signal.leads).toEqual(['I', 'II'])
    expect(result.signal.samplingRateHz).toBe(500)
    expect(result.signal.samples[0]).toEqual([1, -0.5, 0, 0.25])
    expect(result.signal.samples[1]).toEqual([0, 1, 2, -1])
    expect(result.signal.durationSeconds).toBeCloseTo(4 / 500)
  })

  it('applies a non-zero baseline', () => {
    const leads = ['I']
    const record = buildRecord(leads, [[1000, 2000]])
    const text = `sample 1 500 2\nsample.dat 16 1000(500)/mV 16 0 0 0 0 I\n`
    const result = parseWfdb(text, record)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.signal.samples[0]).toEqual([0.5, 1.5])
  })

  it('rejects a non-16 format', () => {
    const leads = ['I']
    const record = buildRecord(leads, [[0, 0]])
    const text = `sample 1 500 2\nsample.dat 212 1000(0)/mV 16 0 0 0 0 0 I\n`
    const result = parseWfdb(text, record)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('unsupported_format')
  })

  it('rejects units other than mV', () => {
    const leads = ['I']
    const record = buildRecord(leads, [[0, 0]])
    const text = `sample 1 500 2\nsample.dat 16 1000(0)/uV 16 0 0 0 0 I\n`
    const result = parseWfdb(text, record)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('unsupported_format')
  })

  it('rejects a short data file', () => {
    const leads = ['I', 'II']
    const result = parseWfdb(header(leads, 10), buildRecord(leads, [[0, 0]]))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('invalid_signal')
  })

  it('rejects a header with no signal declarations', () => {
    const result = parseWfdb('sample 2 500 4\n', new Uint8Array())
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_header')
  })

  it('rejects a signal line with too few fields', () => {
    const text = 'sample 1 500 2\nsample.dat 16 1000/mV\n'
    const result = parseWfdb(text, new Uint8Array(4))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_header')
  })
})
