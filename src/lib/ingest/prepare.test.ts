import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { prepareUpload } from './prepare'

describe('upload preparation', () => {
  it('re-encodes an image and drops its EXIF orientation', async () => {
    const input = await sharp({
      create: { width: 12, height: 8, channels: 3, background: '#c33' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer()

    expect((await sharp(input).metadata()).orientation).toBe(6)

    const prepared = await prepareUpload({ mime: 'image/jpeg', extension: 'jpg' }, input)

    expect(prepared.mime).toBe('image/jpeg')
    expect(prepared.extension).toBe('jpg')
    expect((await sharp(prepared.body).metadata()).orientation).toBeUndefined()
    expect(prepared.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('leaves a PDF byte-for-byte', async () => {
    const input = new TextEncoder().encode('%PDF-1.7 synthetic')
    const prepared = await prepareUpload({ mime: 'application/pdf', extension: 'pdf' }, input)

    expect(prepared.body.equals(Buffer.from(input))).toBe(true)
    expect(prepared.mime).toBe('application/pdf')
  })
})
