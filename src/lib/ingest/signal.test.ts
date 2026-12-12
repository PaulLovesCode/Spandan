import { describe, expect, it } from 'vitest'
import { canonicalSignalSchema, finalizeSignal } from './signal'

const base = {
  leads: ['I', 'II'],
  samplingRateHz: 500,
  units: 'mV' as const,
  samples: [
    [0.1, 0.2, 0.3, 0.4],
    [0.5, 0.6, 0.7, 0.8],
  ],
  durationSeconds: 4 / 500,
  calibration: { gains: [1000, 1000], baselines: [0, 0] },
  provenance: { format: 'csv' as const, source: 'csv', notes: [] },
}

describe('canonicalSignalSchema', () => {
  it('accepts a well-formed signal', () => {
    expect(canonicalSignalSchema.safeParse(base).success).toBe(true)
  })

  it('rejects a lead/sample count mismatch', () => {
    const parsed = canonicalSignalSchema.safeParse({ ...base, samples: [[0.1]] })
    expect(parsed.success).toBe(false)
  })

  it('rejects unequal lead lengths', () => {
    const parsed = canonicalSignalSchema.safeParse({
      ...base,
      samples: [[0.1, 0.2], [0.3]],
    })
    expect(parsed.success).toBe(false)
  })

  it('rejects a duration that disagrees with samples / rate', () => {
    const parsed = canonicalSignalSchema.safeParse({ ...base, durationSeconds: 1 })
    expect(parsed.success).toBe(false)
  })

  it('rejects a missing calibration entry', () => {
    const parsed = canonicalSignalSchema.safeParse({
      ...base,
      calibration: { gains: [1000], baselines: [0, 0] },
    })
    expect(parsed.success).toBe(false)
  })
})

describe('finalizeSignal', () => {
  it('returns the parsed signal when valid', () => {
    const result = finalizeSignal(base)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.signal.leads).toEqual(['I', 'II'])
  })

  it('returns a structured error with a field path when invalid', () => {
    const result = finalizeSignal({ ...base, samplingRateHz: -1 })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('invalid_signal')
      expect(result.error.field).toBe('samplingRateHz')
    }
  })
})
