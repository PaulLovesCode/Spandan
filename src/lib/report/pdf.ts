import { chromium } from 'playwright'
import type { ReportPayload } from './payload'
import { reportDocumentHtml } from './print'

/** docs/REPORT_SPEC.md §8 criterion 7. */
export const MAX_REPORT_PDF_BYTES = 2 * 1024 * 1024

export type ReportPdf =
  { ok: true; body: Uint8Array } | { ok: false; error: 'too_large' | 'render_failed' }

/**
 * T-017: print the standalone report document to a text-searchable A4 PDF.
 * A browser is launched per report because a long-lived Chromium in a Next
 * server is a deployment concern, and a report is generated once, not per view.
 */
export async function reportPdf(
  payload: ReportPayload,
  verificationUrl: string,
  qrSvg: string,
): Promise<ReportPdf> {
  const html = reportDocumentHtml(payload, verificationUrl, qrSvg)
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
  try {
    browser = await chromium.launch()
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'load' })
    await page.emulateMedia({ media: 'print' })
    const body = new Uint8Array(
      await page.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
      }),
    )
    if (body.byteLength > MAX_REPORT_PDF_BYTES) return { ok: false, error: 'too_large' }
    return { ok: true, body }
  } catch {
    return { ok: false, error: 'render_failed' }
  } finally {
    await browser?.close()
  }
}
