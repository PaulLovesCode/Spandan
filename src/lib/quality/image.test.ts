import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { assessImage } from './image'

async function page(width: number, height: number): Promise<Buffer> {
  const lines = Buffer.from(
    `<svg width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#f0f0f0"/>
      ${Array.from({ length: Math.floor(height / 16) }, (_, i) => `<rect x="40" y="${i * 16}" width="${width - 80}" height="3" fill="#222"/>`).join('')}
    </svg>`,
  )
  return sharp(lines).jpeg({ quality: 95 }).toBuffer()
}

describe('image quality assessment', () => {
  it('accepts a large, sharp page', async () => {
    const report = await assessImage(await page(1600, 1200))

    expect(report.verdict).toBe('ok')
  })

  it('rejects a small image as low resolution', async () => {
    const report = await assessImage(await page(800, 600))

    expect(report.verdict).toBe('retake')
    expect(report.verdict === 'retake' ? report.reasons : []).toContain('low_resolution')
  })

  it('rejects a flat white image as blank', async () => {
    const blank = await sharp({
      create: { width: 1600, height: 1200, channels: 3, background: '#fafafa' },
    })
      .jpeg()
      .toBuffer()

    const report = await assessImage(blank)

    expect(report.verdict).toBe('retake')
    expect(report.verdict === 'retake' ? report.reasons : []).toContain('blank_page')
  })
})
