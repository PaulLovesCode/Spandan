import { describe, expect, it } from 'vitest'
import { parseSignalFiles } from './signal-file'

const PTB_XL_LEADS = ['I', 'II', 'III', 'AVR', 'AVL', 'AVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6']

/** A PTB-XL-shaped record: 12 leads, format 16, 500 Hz, per-lead gain. */
function buildPtbXl(sampleCount = 8) {
  const gains = PTB_XL_LEADS.map((_, index) => 1000 + index * 100)
  const header = [
    `00001_lr 12 500 ${sampleCount}`,
    ...PTB_XL_LEADS.map(
      (lead, index) => `00001_lr.dat 16 ${gains[index]}(0)/mV 16 0 0 0 0 ${lead}`,
    ),
  ].join('\n')

  const bytes = new Uint8Array(PTB_XL_LEADS.length * sampleCount * 2)
  const view = new DataView(bytes.buffer)
  let offset = 0
  for (let sample = 0; sample < sampleCount; sample += 1) {
    for (let lead = 0; lead < PTB_XL_LEADS.length; lead += 1) {
      view.setInt16(offset, (sample + 1) * 100, true)
      offset += 2
    }
  }

  return {
    gains,
    header: new TextEncoder().encode(header),
    data: bytes,
  }
}

describe('parseSignalFiles', () => {
  it('loads a PTB-XL-shaped record and round-trips lead order and gains', () => {
    const record = buildPtbXl()
    const result = parseSignalFiles([
      { name: '00001_lr.hea', bytes: record.header },
      { name: '00001_lr.dat', bytes: record.data },
    ])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.signal.leads).toEqual(PTB_XL_LEADS)
    expect(result.signal.calibration.gains).toEqual(record.gains)
    expect(result.signal.samplingRateHz).toBe(500)
    expect(result.signal.provenance.format).toBe('wfdb')
    // Every lead carries the same 8 samples, scaled by its own gain.
    expect(result.signal.samples[0]).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8])
  })

  it('routes a CSV upload with the supplied sampling rate', () => {
    const result = parseSignalFiles(
      [{ name: 'strip.csv', bytes: new TextEncoder().encode('I,II\n0.1,0.2\n') }],
      {
        samplingRateHz: 250,
      },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.signal.samplingRateHz).toBe(250)
    expect(result.signal.provenance.format).toBe('csv')
  })

  it.each(['xml', 'scp', 'dcm', 'dicom'])('returns unsupported_format for .%s', (extension) => {
    const result = parseSignalFiles([{ name: `record.${extension}`, bytes: new Uint8Array(4) }])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('unsupported_format')
  })

  it('returns malformed_header when the .dat is missing', () => {
    const record = buildPtbXl()
    const result = parseSignalFiles([{ name: '00001_lr.hea', bytes: record.header }])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('malformed_header')
  })

  it('rejects two CSVs in one upload', () => {
    const bytes = new TextEncoder().encode('I\n0.1\n')
    const result = parseSignalFiles(
      [
        { name: 'a.csv', bytes },
        { name: 'b.csv', bytes },
      ],
      { samplingRateHz: 500 },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('invalid_signal')
  })

  it('returns unsupported_format for an unknown extension', () => {
    const result = parseSignalFiles([
      { name: 'strip.txt', bytes: new TextEncoder().encode('I\n0.1\n') },
    ])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('unsupported_format')
  })
})
