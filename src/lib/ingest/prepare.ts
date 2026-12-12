import { createHash } from 'node:crypto'
import sharp from 'sharp'
import type { DetectedFile } from './magic'
import { sanitisePdf } from './sanitise'

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

export type PreparedUpload = {
  body: Buffer
  mime: string
  extension: string
  sha256: string
}

/** Upload preparation failed for a reason the route can name to the user. */
export class UploadError extends Error {
  constructor(readonly code: 'encrypted_pdf' | 'invalid_pdf') {
    super(code)
    this.name = 'UploadError'
  }
}

/**
 * Re-encodes images before storage: this drops EXIF (including GPS) and bakes
 * in orientation. PDFs are rewritten to drop document info, XMP, thumbnails,
 * and attachments while keeping the text layer (T-030).
 */
export async function prepareUpload(
  detected: DetectedFile,
  input: Uint8Array,
): Promise<PreparedUpload> {
  let body = Buffer.from(input)
  let mime = detected.mime
  let extension = detected.extension

  if (detected.mime.startsWith('image/')) {
    body = await sharp(body, { failOn: 'error' }).rotate().jpeg({ quality: 95 }).toBuffer()
    mime = 'image/jpeg'
    extension = 'jpg'
  } else if (detected.mime === 'application/pdf') {
    const sanitised = await sanitisePdf(input)
    if (!sanitised.ok) throw new UploadError(sanitised.error)
    body = Buffer.from(sanitised.body)
  }

  return {
    body,
    mime,
    extension,
    sha256: createHash('sha256').update(body).digest('hex'),
  }
}
