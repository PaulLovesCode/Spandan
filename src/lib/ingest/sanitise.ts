import { PDFDict, PDFDocument, PDFName, PDFRef } from 'pdf-lib'

/**
 * T-030: rewrite an uploaded PDF before storage.
 *
 * Removes the document info dictionary, XMP metadata, page thumbnails, and
 * embedded-file attachments. The page content streams are untouched, so the
 * text layer and geometry still parse with `parsePdfReport`. Encrypted PDFs are
 * rejected rather than stored, because they cannot be inspected and may hide
 * clinical content.
 *
 * shortcut: annotations that carry their own file attachment are not walked;
 * add annotation cleanup before accepting PDFs from untrusted bulk uploaders.
 */
export type SanitisedPdf =
  { ok: true; body: Uint8Array } | { ok: false; error: 'encrypted_pdf' | 'invalid_pdf' }

function drop(pdf: PDFDocument, dict: PDFDict, key: PDFName): void {
  const value = dict.get(key)
  if (value instanceof PDFRef) pdf.context.delete(value)
  dict.delete(key)
}

export async function sanitisePdf(input: Uint8Array): Promise<SanitisedPdf> {
  let pdf: PDFDocument
  try {
    pdf = await PDFDocument.load(input, {
      ignoreEncryption: true,
      updateMetadata: false,
    })
  } catch {
    return { ok: false, error: 'invalid_pdf' }
  }

  // pdf-lib's EncryptedPDFError loses its prototype under its ES5 build, so
  // instanceof is unreliable; the trailer is the source of truth.
  if (pdf.context.trailerInfo.Encrypt) {
    return { ok: false, error: 'encrypted_pdf' }
  }

  // A PDF with no page tree is not a report. Malformed structures can throw
  // from getPages/catalog, so treat any of that as an unreadable file.
  try {
    const pages = pdf.getPages()
    if (pages.length === 0) return { ok: false, error: 'invalid_pdf' }

    const { context } = pdf
    const info = context.lookup(context.trailerInfo.Info)
    if (info instanceof PDFDict) {
      for (const key of info.keys()) drop(pdf, info, key)
      if (context.trailerInfo.Info instanceof PDFRef) {
        context.delete(context.trailerInfo.Info)
      }
      context.trailerInfo.Info = undefined
    }

    // Names holds the embedded-files tree (and JavaScript name trees). Removing
    // the whole entry is deliberate: named destinations are not needed for a
    // report, and no name tree should survive an untrusted upload.
    drop(pdf, pdf.catalog, PDFName.of('Metadata'))
    drop(pdf, pdf.catalog, PDFName.of('Names'))
    drop(pdf, pdf.catalog, PDFName.of('AF'))

    for (const page of pages) {
      drop(pdf, page.node, PDFName.of('Thumb'))
      drop(pdf, page.node, PDFName.of('AF'))
    }

    return { ok: true, body: await pdf.save({ useObjectStreams: false }) }
  } catch {
    return { ok: false, error: 'invalid_pdf' }
  }
}
