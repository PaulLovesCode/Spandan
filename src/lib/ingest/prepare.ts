import { createHash } from 'node:crypto'
import sharp from 'sharp'
import type { DetectedFile } from './magic'

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

export type PreparedUpload = {
  body: Buffer
  mime: string
  extension: string
  sha256: string
}

/**
 * Re-encodes images before storage: this drops EXIF (including GPS) and bakes
 * in orientation. PDFs are stored byte-for-byte; they carry no EXIF.
 * shortcut: PDF metadata is stored byte-for-byte and not stripped; add a
 * sanitiser before real PHI is processed (T-030).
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
  }

  return {
    body,
    mime,
    extension,
    sha256: createHash('sha256').update(body).digest('hex'),
  }
}
