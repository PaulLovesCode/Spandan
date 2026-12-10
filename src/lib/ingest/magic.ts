export type DetectedFile = { mime: string; extension: string }

/**
 * Sniffs the first bytes. The browser's `file.type` is a hint only; a renamed
 * executable must never reach storage.
 */
export function detectFile(bytes: Uint8Array): DetectedFile | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)))

  if (ascii(0, 5) === '%PDF-') return { mime: 'application/pdf', extension: 'pdf' }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', extension: 'jpg' }
  }
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG' && bytes[4] === 0x0d) {
    return { mime: 'image/png', extension: 'png' }
  }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return { mime: 'image/webp', extension: 'webp' }
  }
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return { mime: 'image/tiff', extension: 'tiff' }
  }
  return null
}
