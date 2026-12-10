import { describe, expect, it } from 'vitest'
import { detectFile } from './magic'

const bytes = (...values: number[]) => new Uint8Array(values)
const text = (value: string) => new TextEncoder().encode(value)

describe('file sniffing', () => {
  it('accepts the supported formats', () => {
    expect(detectFile(text('%PDF-1.7'))).toEqual({ mime: 'application/pdf', extension: 'pdf' })
    expect(detectFile(bytes(0xff, 0xd8, 0xff, 0xe0))).toEqual({
      mime: 'image/jpeg',
      extension: 'jpg',
    })
    expect(detectFile(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toEqual({
      mime: 'image/png',
      extension: 'png',
    })
    expect(detectFile(text('RIFF0000WEBP'))).toEqual({ mime: 'image/webp', extension: 'webp' })
    expect(detectFile(bytes(0x49, 0x49, 0x2a, 0x00))).toEqual({
      mime: 'image/tiff',
      extension: 'tiff',
    })
  })

  it('rejects an executable renamed to .pdf', () => {
    expect(detectFile(text('MZ\x90\x00'))).toBeNull()
  })

  it('rejects empty and unknown data', () => {
    expect(detectFile(bytes())).toBeNull()
    expect(detectFile(text('not a document'))).toBeNull()
  })
})
