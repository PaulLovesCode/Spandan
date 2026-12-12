import { chromium, type Browser } from 'playwright'
import type { ReportPayload } from './payload'
import { reportDocumentHtml } from './print'

/** docs/REPORT_SPEC.md §8 criterion 7. */
export const MAX_REPORT_PDF_BYTES = 2 * 1024 * 1024

export type ReportPdf =
  { ok: true; body: Uint8Array } | { ok: false; error: 'too_large' | 'render_failed' }

async function renderReport(
  browser: Browser,
  payload: ReportPayload,
  verificationUrl: string,
  qrSvg: string,
): Promise<ReportPdf> {
  try {
    const page = await browser.newPage()
    try {
      await page.setContent(reportDocumentHtml(payload, verificationUrl, qrSvg), {
        waitUntil: 'load',
      })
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
    } finally {
      await page.close()
    }
  } catch {
    return { ok: false, error: 'render_failed' }
  }
}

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
  let browser: Browser | undefined
  try {
    browser = await chromium.launch()
    return await renderReport(browser, payload, verificationUrl, qrSvg)
  } catch {
    return { ok: false, error: 'render_failed' }
  } finally {
    await browser?.close()
  }
}

/**
 * T-022: a data export can hold dozens of reports. One browser renders them in
 * sequence so a 50-study export stays inside the export time budget.
 */
export async function reportPdfs(
  items: { payload: ReportPayload; verificationUrl: string; qrSvg: string }[],
): Promise<ReportPdf[]> {
  if (items.length === 0) return []
  let browser: Browser | undefined
  try {
    browser = await chromium.launch()
    const results: ReportPdf[] = []
    for (const item of items) {
      results.push(await renderReport(browser, item.payload, item.verificationUrl, item.qrSvg))
    }
    return results
  } catch {
    return items.map(() => ({ ok: false, error: 'render_failed' }))
  } finally {
    await browser?.close()
  }
}
