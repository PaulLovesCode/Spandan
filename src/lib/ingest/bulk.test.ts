import { describe, expect, it } from 'vitest'
import {
  extractZipEntries,
  formatBulkFailuresCsv,
  processBulkFiles,
  type BulkInputFile,
} from './bulk'

function buildStoredZip(entries: Array<{ name: string; content: Uint8Array }>): Uint8Array {
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.name)
    const local = new Uint8Array(30 + nameBytes.length + entry.content.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(8, 0, true) // stored
    lv.setUint32(18, entry.content.length, true)
    lv.setUint32(22, entry.content.length, true)
    lv.setUint16(26, nameBytes.length, true)
    local.set(nameBytes, 30)
    local.set(entry.content, 30 + nameBytes.length)
    localParts.push(local)

    const central = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(central.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(10, 0, true) // stored
    cv.setUint32(20, entry.content.length, true)
    cv.setUint32(24, entry.content.length, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint32(42, offset, true)
    central.set(nameBytes, 46)
    centralParts.push(central)

    offset += local.length
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)

  const out = new Uint8Array(offset + centralSize + eocd.length)
  let pos = 0
  for (const p of [...localParts, ...centralParts, eocd]) {
    out.set(p, pos)
    pos += p.length
  }
  return out
}

describe('bulk upload', () => {
  it('processes 50 files with partial success and isolates corrupt files', async () => {
    const files: BulkInputFile[] = Array.from({ length: 50 }, (_, i) => ({
      filename: `ecg-${i + 1}.png`,
      bytes: new Uint8Array([i]),
    }))

    const result = await processBulkFiles(files, async (file, index) => {
      if (index === 7 || index === 23) {
        const err = new Error('Corrupt image header') as Error & { code?: string }
        err.code = 'unsupported_format'
        throw err
      }
      return { studyId: `study-${index + 1}` }
    })

    expect(result.total).toBe(50)
    expect(result.succeeded).toBe(48)
    expect(result.failed).toBe(2)
    expect(result.rows).toHaveLength(50)
    expect(result.rows[7]).toMatchObject({
      index: 7,
      filename: 'ecg-8.png',
      status: 'failed',
      errorCode: 'unsupported_format',
    })
    expect(result.rows[8]).toMatchObject({
      index: 8,
      filename: 'ecg-9.png',
      status: 'created',
      studyId: 'study-9',
    })
  })

  it('formats failures as RFC-4180 CSV', () => {
    const csv = formatBulkFailuresCsv([
      { index: 0, filename: 'ok.png', status: 'created', studyId: 's1' },
      {
        index: 1,
        filename: 'bad, "file".pdf',
        status: 'failed',
        errorCode: 'invalid_pdf',
        errorMessage: 'Could not read',
      },
    ])

    expect(csv).toBe(
      'index,filename,error_code,error_message\n1,"bad, ""file"".pdf",invalid_pdf,Could not read',
    )
  })

  it('extracts entries from a ZIP archive', () => {
    const zip = buildStoredZip([
      { name: 'a.png', content: new Uint8Array([1, 2, 3]) },
      { name: 'b.pdf', content: new Uint8Array([4, 5]) },
    ])
    const entries = extractZipEntries(zip)
    expect(entries).toHaveLength(2)
    expect(entries[0]?.filename).toBe('a.png')
    expect(Array.from(entries[0]?.bytes ?? [])).toEqual([1, 2, 3])
    expect(entries[1]?.filename).toBe('b.pdf')
  })
})
