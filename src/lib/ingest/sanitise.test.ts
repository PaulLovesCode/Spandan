import { PDFDocument, PDFName } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { buildReportPdf } from '@/test/fixtures/pdf-reports'
import { parsePdfReport } from './pdf'
import { sanitisePdf } from './sanitise'

/** A valid report PDF deliberately carrying every metadata surface T-030 removes. */
async function dirtyPdf(): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(await buildReportPdf('columnar'), {
    updateMetadata: false,
  })
  pdf.setTitle('TITLE-MARKER')
  pdf.setAuthor('AUTHOR-MARKER')
  pdf.setCreator('CREATOR-MARKER')
  pdf.setProducer('PRODUCER-MARKER')
  pdf.setSubject('SUBJECT-MARKER')
  pdf.setKeywords(['KEYWORD-MARKER'])

  pdf.catalog.set(
    PDFName.of('Metadata'),
    pdf.context.register(pdf.context.stream('XMP-MARKER', { Type: 'Metadata', Subtype: 'XML' })),
  )

  const page = pdf.getPages()[0]
  if (!page) throw new Error('fixture PDF has no page')
  page.node.set(
    PDFName.of('Thumb'),
    pdf.context.register(pdf.context.stream('THUMB-MARKER', { Type: 'XObject', Subtype: 'Image' })),
  )

  await pdf.attach(new TextEncoder().encode('ATTACHMENT-MARKER'), 'notes.txt')
  return pdf.save({ useObjectStreams: false })
}

function addEncryptDictionary(input: Uint8Array): Uint8Array {
  // pdf-lib writes an XRef stream, so the trailer keys live in its dictionary.
  const text = Buffer.from(input).toString('latin1')
  const start = text.lastIndexOf('/Type /XRef')
  const dictEnd = text.indexOf('>>', start)
  const patched =
    text.slice(0, dictEnd) + ' /Encrypt << /Filter /Standard >>\n' + text.slice(dictEnd)
  return Uint8Array.from(Buffer.from(patched, 'latin1'))
}

describe('sanitisePdf', () => {
  it('removes info, XMP, thumbnails, and attachments and keeps the text layer', async () => {
    const input = await dirtyPdf()
    const result = await sanitisePdf(input)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    // No removed object may survive anywhere in the bytes, referenced or not.
    expect(Buffer.from(result.body).toString('latin1')).not.toContain('MARKER')

    const pdf = await PDFDocument.load(result.body, { updateMetadata: false })
    expect(pdf.getTitle()).toBeUndefined()
    expect(pdf.getAuthor()).toBeUndefined()
    expect(pdf.getCreator()).toBeUndefined()
    expect(pdf.getProducer()).toBeUndefined()
    expect(pdf.getSubject()).toBeUndefined()
    expect(pdf.getKeywords()).toBeUndefined()
    expect(pdf.catalog.get(PDFName.of('Metadata'))).toBeUndefined()
    expect(pdf.catalog.get(PDFName.of('Names'))).toBeUndefined()
    const page = pdf.getPages()[0]
    if (!page) throw new Error('sanitised PDF has no page')
    expect(page.node.get(PDFName.of('Thumb'))).toBeUndefined()

    const parsed = await parsePdfReport(result.body)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.reading.measurements.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('rejects an encrypted PDF instead of storing it', async () => {
    const input = addEncryptDictionary(await buildReportPdf('columnar'))
    await expect(sanitisePdf(input)).resolves.toEqual({
      ok: false,
      error: 'encrypted_pdf',
    })
  })

  it('rejects bytes that are not a PDF', async () => {
    await expect(sanitisePdf(new TextEncoder().encode('not a pdf'))).resolves.toEqual({
      ok: false,
      error: 'invalid_pdf',
    })
  })
})
