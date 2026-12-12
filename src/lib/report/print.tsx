// The edge build is the same React renderer, but Next refuses an app-route
// chain that imports 'react-dom/server'. PDF export (T-022) runs in a route.
import { renderToStaticMarkup } from 'react-dom/server.edge'
import { ClinicReport, ConsumerReport, LabReport } from '@/components/report/renderers'
import { DISCLAIMERS } from '@/lib/disclaimers'
import type { ReportPayload } from './payload'

/**
 * T-017 print document. The screen renderers use the app's Tailwind classes;
 * the PDF is printed from a standalone document, so this stylesheet handles the
 * semantic elements directly. Keep it small: if the report layout grows, add
 * the rule here so the printed copy stays legible in grayscale.
 */
const PRINT_CSS = `
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body {
  color: #1c2b25;
  font-family: "Segoe UI", Arial, sans-serif;
  font-size: 10.5pt;
  line-height: 1.45;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
article { display: block; max-width: none; }
h1, h2, h3, p, ul, table { margin: 0; }
h1 { font-family: Georgia, "Times New Roman", serif; font-size: 20pt; line-height: 1.15; margin-bottom: 3pt; }
h2 { font-size: 8pt; text-transform: uppercase; color: #5e6f66; margin-bottom: 4pt; }
section { margin: 11pt 0; break-inside: avoid; }
section > * + * { margin-top: 5pt; }
p { margin: 2pt 0; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; }
th { text-align: left; font-weight: 600; color: #5e6f66; }
th, td { padding: 3pt 6pt 3pt 0; border-bottom: .5pt solid #d8d2c4; vertical-align: top; }
.tabular-nums { font-variant-numeric: tabular-nums; }
.card { border: .5pt solid #d8d2c4; border-radius: 5pt; padding: 8pt; background: #fbfaf6; }
.eyebrow { font-size: 8pt; text-transform: uppercase; color: #5e6f66; }
.display { font-family: Georgia, "Times New Roman", serif; }
.text-ink-muted { color: #5e6f66; }
[role="note"] {
  border: 1pt solid #b7791f;
  background: #fdf6e7;
  color: #3b2a10;
  padding: 6pt 9pt;
  border-radius: 5pt;
  font-weight: 600;
}
[aria-label^="Triage"] { border-left: 4pt solid #5e6f66; padding: 9pt 11pt; }
[aria-label^="Triage"] > p:first-child {
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: .04em;
  text-transform: uppercase;
}
[aria-label^="Triage: Emergency"] { border-left-color: #a12d24; }
[aria-label^="Triage: Emergency"] > p:first-child { color: #a12d24; }
[aria-label^="Triage: Needs a doctor"] { border-left-color: #9a5b00; }
[aria-label^="Triage: Needs a doctor"] > p:first-child { color: #9a5b00; }
[aria-label^="Triage: Nothing urgent found"] { border-left-color: #2f6b4f; }
[aria-label^="Triage: Nothing urgent found"] > p:first-child { color: #2f6b4f; }
[aria-label^="Triage: Cannot assess"] { border-left-color: #4b5563; }
[aria-label^="Triage: Cannot assess"] > p:first-child { color: #4b5563; }
ul { padding-left: 14pt; }
sup { font-size: 70%; color: #5e6f66; }
details { border: .5pt solid #d8d2c4; border-radius: 5pt; padding: 8pt; background: #fbfaf6; }
summary { font-weight: 600; }
footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8pt;
  border-top: .5pt solid #d8d2c4;
  margin-top: 12pt;
  padding-top: 6pt;
  font-size: 8pt;
  color: #5e6f66;
}
.report-qr {
  display: flex;
  align-items: center;
  gap: 10pt;
  margin-top: 14pt;
  padding-top: 8pt;
  border-top: .5pt solid #d8d2c4;
  break-inside: avoid;
}
.report-qr-code svg { display: block; width: 30mm; height: 30mm; }
.report-qr-text { font-size: 7.5pt; color: #5e6f66; }
.report-qr-text p { word-break: break-all; }
.report-qr-text p:first-child { color: #1c2b25; font-size: 8.5pt; }
@media print { a { color: inherit; text-decoration: none; } }
`

function PrintableReport({ payload }: { payload: ReportPayload }) {
  switch (payload.meta.kind) {
    case 'clinic':
      return <ClinicReport payload={payload} />
    case 'lab':
      return <LabReport payload={payload} />
    default:
      return <ConsumerReport payload={payload} />
  }
}

/**
 * A complete HTML document for the print route / Playwright. The QR image is
 * passed in already rendered so this function stays synchronous and testable.
 */
export function reportDocumentHtml(
  payload: ReportPayload,
  verificationUrl: string,
  qrSvg: string,
): string {
  const report = renderToStaticMarkup(<PrintableReport payload={payload} />)
  const status =
    payload.meta.status === 'verified'
      ? 'This report has been reviewed by a doctor.'
      : DISCLAIMERS.unverifiedLabel

  const document = (
    <html lang={payload.meta.language}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`Report ${payload.meta.reportId}`}</title>
        <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      </head>
      <body>
        <div dangerouslySetInnerHTML={{ __html: report }} />
        <section className="report-qr">
          <div className="report-qr-code" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <div className="report-qr-text">
            <p>
              <strong>Scan to verify this report</strong>
            </p>
            <p>{verificationUrl}</p>
            <p>{status}</p>
          </div>
        </section>
      </body>
    </html>
  )

  return `<!doctype html>${renderToStaticMarkup(document)}`
}
