import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { DISCLAIMERS } from '@/lib/disclaimers'
import { MAX_REPORT_PDF_BYTES, reportPdf } from '@/lib/report/pdf'
import { reportDocumentHtml } from '@/lib/report/print'
import { provenanceQrSvg } from '@/lib/report/qr'
import { provenanceUrl } from '@/lib/report/provenance'
import { syntheticReportPayload } from '@/test/fixtures/report-payload'

const require = createRequire(import.meta.url)
const standardFontDataUrl = `${join(
  dirname(require.resolve('pdfjs-dist/package.json')),
  'standard_fonts',
)}/`

const payload = syntheticReportPayload()
const url = provenanceUrl('https://spandan.example', 'signed.token')
const qr = provenanceQrSvg(url)

async function textOf(data: Uint8Array): Promise<string> {
  const task = getDocument({
    data,
    standardFontDataUrl,
    useSystemFonts: true,
    verbosity: 0,
  })
  const document = await task.promise
  let text = ''
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    text += content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
    text += '\n'
  }
  await task.destroy()
  return text
}

describe('print document', () => {
  it('wraps the renderer with the verification link and QR', () => {
    const html = reportDocumentHtml(payload, url, qr)
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain(url)
    expect(html).toContain('Scan to verify this report')
    expect(html).toContain(DISCLAIMERS.unverifiedLabel)
    expect(html).toContain(payload.patient.displayName)
    expect(html).toContain(qr.slice(0, 40))
  })
})

describe('report PDF', () => {
  it('is a text-searchable A4 PDF under 2 MB', async () => {
    const result = await reportPdf(payload, url, qr)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.body.byteLength).toBeLessThan(MAX_REPORT_PDF_BYTES)

    const pdf = await PDFDocument.load(result.body)
    const page = pdf.getPages()[0]
    expect(page).toBeDefined()
    const size = page?.getSize()
    expect(size?.width).toBeCloseTo(595.28, 0)
    expect(size?.height).toBeCloseTo(841.89, 0)

    const text = await textOf(result.body)
    expect(text).toContain(payload.meta.reportId)
    expect(text).toContain(DISCLAIMERS.unverifiedLabel)
    expect(text).toContain(DISCLAIMERS.consumerTop.slice(0, 40))
    expect(text).toContain('Heart rate')
    expect(text).toContain(payload.patient.patientRef)
    expect(text).not.toContain('undefined')
    expect(text).not.toContain('NaN')
  }, 60_000)

  it('prints a verified clinic report with the reviewer block', async () => {
    const verified = syntheticReportPayload({
      meta: { ...payload.meta, kind: 'clinic', status: 'verified' },
      review: {
        reviewerName: 'Synthetic Rao',
        reviewerRegNo: 'KA-00000',
        reviewedAt: '2026-12-12T11:00:00+05:30',
        decision: 'verified',
        notes: null,
      },
    })
    const result = await reportPdf(verified, url, qr)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const text = await textOf(result.body)
    expect(text).toContain('Synthetic Rao')
    expect(text).toContain('KA-00000')
    expect(text).not.toContain(DISCLAIMERS.unverifiedLabel)
  }, 60_000)
}, 60_000)
