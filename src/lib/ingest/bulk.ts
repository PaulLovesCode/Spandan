import { inflateRawSync } from 'node:zlib'

export type BulkInputFile = {
  filename: string
  bytes: Uint8Array
}

export type BulkFileOutcome = {
  index: number
  filename: string
  status: 'created' | 'failed'
  studyId?: string
  errorCode?: string
  errorMessage?: string
}

export type BulkUploadResult = {
  total: number
  succeeded: number
  failed: number
  rows: BulkFileOutcome[]
}

const ZIP_LOCAL_FILE_HEADER = 0x04034b50
const ZIP_CENTRAL_DIR_HEADER = 0x02014b50
const ZIP_END_OF_CENTRAL_DIR = 0x06054b50

/**
 * Minimal, dependency-free ZIP reader for stored (method 0) and deflated
 * (method 8) entries. Skips directories and macOS resource forks.
 */
export function extractZipEntries(zipBytes: Uint8Array): BulkInputFile[] {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength)
  if (zipBytes.byteLength < 22) {
    throw new Error('Invalid ZIP archive: too small')
  }

  let eocdOffset = -1
  for (let i = zipBytes.byteLength - 22; i >= Math.max(0, zipBytes.byteLength - 65_557); i -= 1) {
    if (view.getUint32(i, true) === ZIP_END_OF_CENTRAL_DIR) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: end of central directory not found')
  }

  const centralDirOffset = view.getUint32(eocdOffset + 16, true)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const entries: BulkInputFile[] = []

  let offset = centralDirOffset
  for (let i = 0; i < totalEntries; i += 1) {
    if (offset + 46 > zipBytes.byteLength || view.getUint32(offset, true) !== ZIP_CENTRAL_DIR_HEADER) {
      throw new Error('Invalid ZIP archive: corrupt central directory')
    }
    const method = view.getUint16(offset + 10, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const nameLen = view.getUint16(offset + 28, true)
    const extraLen = view.getUint16(offset + 30, true)
    const commentLen = view.getUint16(offset + 32, true)
    const localHeaderOffset = view.getUint32(offset + 42, true)
    const filename = new TextDecoder().decode(zipBytes.subarray(offset + 46, offset + 46 + nameLen))
    offset += 46 + nameLen + extraLen + commentLen

    if (filename.endsWith('/') || filename.startsWith('__MACOSX/')) continue

    if (
      localHeaderOffset + 30 > zipBytes.byteLength ||
      view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_FILE_HEADER
    ) {
      throw new Error(`Invalid ZIP archive: corrupt local header for ${filename}`)
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true)
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const compressed = zipBytes.subarray(dataStart, dataStart + compressedSize)

    let bytes: Uint8Array
    if (method === 0) {
      bytes = new Uint8Array(compressed)
    } else if (method === 8) {
      bytes = new Uint8Array(inflateRawSync(compressed))
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${filename}`)
    }

    entries.push({ filename, bytes })
  }

  return entries
}

/**
 * Processes each file independently so a corrupt or invalid file never blocks
 * the rest of the batch.
 */
export async function processBulkFiles(
  files: BulkInputFile[],
  processor: (file: BulkInputFile, index: number) => Promise<{ studyId: string }>,
): Promise<BulkUploadResult> {
  const rows: BulkFileOutcome[] = []

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!
    try {
      const result = await processor(file, index)
      rows.push({
        index,
        filename: file.filename,
        status: 'created',
        studyId: result.studyId,
      })
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'processing_failed'
      const message = error instanceof Error ? error.message : 'Processing failed'
      rows.push({
        index,
        filename: file.filename,
        status: 'failed',
        errorCode: code,
        errorMessage: message,
      })
    }
  }

  const succeeded = rows.filter((r) => r.status === 'created').length
  return {
    total: rows.length,
    succeeded,
    failed: rows.length - succeeded,
    rows,
  }
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function formatBulkFailuresCsv(rows: BulkFileOutcome[]): string {
  const header = 'index,filename,error_code,error_message'
  const lines = rows
    .filter((r) => r.status === 'failed')
    .map((r) =>
      [
        String(r.index),
        escapeCsvCell(r.filename),
        escapeCsvCell(r.errorCode ?? 'processing_failed'),
        escapeCsvCell(r.errorMessage ?? ''),
      ].join(','),
    )
  return [header, ...lines].join('\n')
}
