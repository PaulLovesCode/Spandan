import { finalizeSignal, type SignalParseResult } from './signal'

/**
 * CSV with one header row of lead names and one sample per row, values in mV.
 * There is no time column: the sampling rate is part of the upload metadata, so
 * a first column named time/t/timestamp is rejected instead of being guessed as
 * a lead.
 */
export function parseCsv(text: string, samplingRateHz: number): SignalParseResult {
  if (!Number.isFinite(samplingRateHz) || samplingRateHz <= 0) {
    return {
      ok: false,
      error: {
        code: 'invalid_signal',
        message: 'A positive sampling rate is required for CSV input.',
        field: 'samplingRateHz',
      },
    }
  }

  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
  while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') lines.pop()

  const headerLine = lines[0]
  if (headerLine === undefined || headerLine.trim() === '') {
    return csvError('CSV input is empty.', 1)
  }

  const leads = headerLine.split(',').map((cell) => cell.trim())
  if (leads.some((lead) => lead === '')) {
    return csvError('Every column needs a lead name.', 1, 'header')
  }
  if (new Set(leads).size !== leads.length) {
    return csvError('Lead names must be unique.', 1, 'header')
  }
  if (['time', 't', 'timestamp', 'sec', 'seconds', 'ms'].includes((leads[0] ?? '').toLowerCase())) {
    return {
      ok: false,
      error: {
        code: 'unsupported_format',
        message: 'A time column is not supported; provide one column per lead.',
        line: 1,
        field: 'header',
      },
    }
  }

  const samples = leads.map(() => [] as number[])
  for (let index = 1; index < lines.length; index += 1) {
    const lineNumber = index + 1
    const line = lines[index] ?? ''
    if (line.trim() === '') return csvError('Blank line inside the sample data.', lineNumber)

    const cells = line.split(',')
    if (cells.length !== leads.length) {
      return csvError(
        `Expected ${leads.length} columns but found ${cells.length}.`,
        lineNumber,
        leads[cells.length] ?? 'row',
      )
    }

    for (let column = 0; column < leads.length; column += 1) {
      const raw = cells[column]?.trim() ?? ''
      const value = raw === '' ? Number.NaN : Number(raw)
      if (!Number.isFinite(value)) {
        return csvError(
          `Value "${raw}" is not a finite number.`,
          lineNumber,
          leads[column] ?? `column ${column + 1}`,
        )
      }
      const lead = samples[column]
      if (!lead) return csvError('Lead column was lost while reading.', lineNumber)
      lead.push(value)
    }
  }

  const sampleCount = samples[0]?.length ?? 0
  if (sampleCount === 0) return csvError('CSV has a header but no samples.', 2)

  return finalizeSignal({
    leads,
    samplingRateHz,
    units: 'mV',
    samples,
    durationSeconds: sampleCount / samplingRateHz,
    calibration: {
      gains: leads.map(() => 1),
      baselines: leads.map(() => 0),
    },
    provenance: { format: 'csv', source: 'csv', notes: ['Values were read as mV.'] },
  })
}

function csvError(message: string, line: number, field?: string): SignalParseResult {
  return {
    ok: false,
    error: { code: 'malformed_csv', message, line, ...(field === undefined ? {} : { field }) },
  }
}
