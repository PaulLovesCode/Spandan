import { parseCsv } from './csv'
import type { SignalParseResult } from './signal'
import { parseWfdb } from './wfdb'

export type SignalFile = { name: string; bytes: Uint8Array }

const UNSUPPORTED = new Set(['xml', 'scp', 'dcm', 'dicom'])

/**
 * Entry point for a signal upload. A WFDB record arrives as a `.hea` plus the
 * `.dat` it names; a CSV arrives alone. Formats we cannot decode return
 * `unsupported_format` with the format named, never a best-effort parse.
 */
export function parseSignalFiles(
  files: SignalFile[],
  options: { samplingRateHz?: number } = {},
): SignalParseResult {
  const byExtension = new Map<string, SignalFile[]>()
  for (const file of files) {
    const extension = extensionOf(file.name)
    const group = byExtension.get(extension) ?? []
    group.push(file)
    byExtension.set(extension, group)
  }

  for (const format of UNSUPPORTED) {
    if (byExtension.has(format)) {
      return {
        ok: false,
        error: {
          code: 'unsupported_format',
          message: `The ${format.toUpperCase()} format is not supported; upload WFDB (.hea + .dat) or CSV.`,
          field: 'format',
        },
      }
    }
  }

  const csv = byExtension.get('csv')
  if (csv) {
    if (csv.length > 1) return invalid('Upload one CSV file at a time.')
    const file = csv[0]
    if (!file) return invalid('CSV file was lost while reading.')
    return parseCsv(decodeText(file.bytes), options.samplingRateHz ?? 0)
  }

  const headers = byExtension.get('hea')
  if (!headers) {
    return {
      ok: false,
      error: {
        code: 'unsupported_format',
        message: 'Upload a WFDB header (.hea) with its data file, or a CSV.',
        field: 'format',
      },
    }
  }
  if (headers.length > 1) return invalid('Upload one WFDB record at a time.')
  const header = headers[0]
  if (!header) return invalid('WFDB header was lost while reading.')

  const dats = byExtension.get('dat') ?? []
  if (dats.length !== 1) {
    return {
      ok: false,
      error: {
        code: 'malformed_header',
        message: 'The WFDB header needs exactly one matching .dat data file.',
        field: 'data',
      },
    }
  }
  const data = dats[0]
  if (!data) return invalid('WFDB data file was lost while reading.')
  return parseWfdb(decodeText(header.bytes), data.bytes)
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}

function invalid(message: string): SignalParseResult {
  return { ok: false, error: { code: 'invalid_signal', message } }
}
