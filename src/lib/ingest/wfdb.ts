import { finalizeSignal, type SignalParseResult } from './signal'

/**
 * WFDB header + signal file. PTB-XL is the reference record shape (format 16,
 * gain in mV). Other formats and units fail with `unsupported_format` rather
 * than being decoded wrongly.
 * shortcut: only format 16 and mV are decoded; add 212/80 and uV/V when a real
 * lab file needs them (T-012 follow-up, needs a de-identified sample).
 */
export function parseWfdb(header: string, data: Uint8Array): SignalParseResult {
  const lines = header
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((text, index) => ({ text: text.trim(), line: index + 1 }))
    .filter(({ text }) => text !== '' && !text.startsWith('#'))

  const declaration = lines[0]
  if (!declaration) {
    return malformed('The header needs a record declaration line.')
  }

  const tokens = declaration.text.split(/\s+/)
  const name = tokens[0] ?? ''
  const leadCount = integer(tokens[1])
  const samplingRateHz = number(tokens[2])
  const sampleCount = integer(tokens[3])
  if (
    name === '' ||
    leadCount === null ||
    leadCount < 1 ||
    samplingRateHz === null ||
    samplingRateHz <= 0 ||
    sampleCount === null ||
    sampleCount < 1
  ) {
    return malformed(
      'Signal declaration must be: record name, lead count, sampling rate, sample count.',
      declaration.line,
    )
  }

  const leadNames: string[] = []
  const gains: number[] = []
  const baselines: number[] = []
  let dataFile: string | null = null

  for (let index = 0; index < leadCount; index += 1) {
    const entry = lines[1 + index]
    if (!entry)
      return malformed(`Header declares ${leadCount} signals but only ${index} are described.`)

    const fields = entry.text.split(/\s+/)
    if (fields.length < 9) {
      return malformed(
        'Signal line is missing one of its eight fields or the lead name.',
        entry.line,
      )
    }

    const [file, format, gainField, , , , , , ...description] = fields
    if (!file || !format || !gainField) {
      return malformed('Signal line is missing its file, format, or gain.', entry.line)
    }
    if (format !== '16') {
      return {
        ok: false,
        error: {
          code: 'unsupported_format',
          message: `WFDB format ${format} is not supported; only 16 is decoded.`,
          line: entry.line,
          field: 'format',
        },
      }
    }

    const gain = parseGain(gainField)
    if (!gain) {
      return malformed('Gain must look like 1000/mV or 1000(0)/mV.', entry.line)
    }
    if (gain.units !== 'mV') {
      return {
        ok: false,
        error: {
          code: 'unsupported_format',
          message: `Units "${gain.units}" are not supported; only mV is decoded.`,
          line: entry.line,
          field: 'units',
        },
      }
    }

    if (dataFile === null) dataFile = file
    if (dataFile !== file) {
      return {
        ok: false,
        error: {
          code: 'unsupported_format',
          message: 'Multi-file WFDB records are not supported.',
          line: entry.line,
          field: 'file',
        },
      }
    }

    const lead = description.join(' ')
    if (lead === '') {
      return malformed('Every signal line needs a lead name.', entry.line)
    }

    leadNames.push(lead)
    gains.push(gain.gain)
    baselines.push(gain.baseline)
  }

  const expectedBytes = leadCount * sampleCount * 2
  if (data.length < expectedBytes) {
    return {
      ok: false,
      error: {
        code: 'invalid_signal',
        message: `Signal file has ${data.length} bytes but the header declares ${expectedBytes}.`,
        field: 'data',
      },
    }
  }

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const samples = Array.from({ length: leadCount }, () => new Array<number>(sampleCount))
  for (let sample = 0; sample < sampleCount; sample += 1) {
    for (let lead = 0; lead < leadCount; lead += 1) {
      const offset = (sample * leadCount + lead) * 2
      const raw = view.getInt16(offset, true)
      const row = samples[lead]
      const gain = gains[lead]
      const baseline = baselines[lead]
      if (!row || gain === undefined || baseline === undefined) {
        return malformed('Signal calibration is incomplete.')
      }
      row[sample] = (raw - baseline) / gain
    }
  }

  return finalizeSignal({
    leads: leadNames,
    samplingRateHz,
    units: 'mV',
    samples,
    durationSeconds: sampleCount / samplingRateHz,
    calibration: { gains, baselines },
    provenance: { format: 'wfdb', source: name, notes: [] },
  })
}

function malformed(message: string, line?: number): SignalParseResult {
  return {
    ok: false,
    error: { code: 'malformed_header', message, ...(line === undefined ? {} : { line }) },
  }
}

function integer(token: string | undefined): number | null {
  if (token === undefined || !/^[+-]?\d+$/.test(token)) return null
  const value = Number(token)
  return Number.isSafeInteger(value) ? value : null
}

function number(token: string | undefined): number | null {
  if (token === undefined) return null
  const value = Number(token)
  return Number.isFinite(value) ? value : null
}

function parseGain(field: string): { gain: number; baseline: number; units: string } | null {
  const match = /^([+]?\d+(?:\.\d+)?)(?:\(([+-]?\d+(?:\.\d+)?)\))?(?:\/(\S+))?$/.exec(field)
  if (!match) return null
  const gain = Number(match[1])
  const baseline = match[2] === undefined ? 0 : Number(match[2])
  const units = match[3] ?? 'mV'
  if (!Number.isFinite(gain) || gain <= 0 || !Number.isFinite(baseline)) return null
  return { gain, baseline, units }
}
