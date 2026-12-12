import { describe, expect, it } from 'vitest'
import { assessQuality } from './assess'

/** Builds a page of horizontal ink lines, optionally tilted by `degrees`. */
function linesPage(options: {
  width?: number
  height?: number
  degrees?: number
  background?: number
}): Uint8Array {
  const width = options.width ?? 640
  const height = options.height ?? 480
  const degrees = options.degrees ?? 0
  const background = options.background ?? 240
  const radians = (degrees * Math.PI) / 180
  const sin = Math.sin(radians)
  const cos = Math.cos(radians)
  const pixels = new Uint8Array(width * height).fill(background)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const r = x * sin + y * cos
      if (((r % 16) + 16) % 16 < 4) pixels[y * width + x] = 30
    }
  }
  return pixels
}

describe('quality gate', () => {
  it('accepts a sharp, straight, full-resolution page', () => {
    const report = assessQuality({
      pixels: linesPage({}),
      width: 640,
      height: 480,
      longEdge: 1600,
    })

    expect(report.verdict).toBe('ok')
    expect(report.verdict === 'deferred' ? [] : report.reasons).toEqual([])
  })

  it('rejects a blank page and never calls it analysable', () => {
    const report = assessQuality({
      pixels: new Uint8Array(640 * 480).fill(210),
      width: 640,
      height: 480,
      longEdge: 1600,
    })

    expect(report.verdict).toBe('retake')
    expect(report.verdict === 'deferred' ? [] : report.reasons).toContain('blank_page')
  })

  it('reports low resolution using the original long edge', () => {
    const report = assessQuality({
      pixels: linesPage({}),
      width: 640,
      height: 480,
      longEdge: 800,
    })

    expect(report.verdict === 'deferred' ? [] : report.reasons).toContain('low_resolution')
  })

  it('reports a blurred page', () => {
    const width = 640
    const height = 480
    const pixels = new Uint8Array(width * height)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        // A smooth gradient has spread but no edges: readable size, unreadable content.
        pixels[y * width + x] = Math.round((x / width) * 120)
      }
    }

    const report = assessQuality({ pixels, width, height, longEdge: 1600 })

    expect(report.verdict === 'deferred' ? [] : report.reasons).toContain('blurry')
  })

  it('measures the tilt of the lines', () => {
    const report = assessQuality({
      pixels: linesPage({ degrees: 8 }),
      width: 640,
      height: 480,
      longEdge: 1600,
    })

    if (report.verdict === 'deferred') throw new Error('unexpected deferred report')
    expect(report.metrics.skewDegrees).toBeGreaterThan(4)
    expect(report.reasons).toContain('skewed')
  })

  it('reports a clipped-white glare patch', () => {
    const width = 640
    const height = 480
    const pixels = linesPage({ width, height })
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width / 2; x += 1) pixels[y * width + x] = 255
    }

    const report = assessQuality({ pixels, width, height, longEdge: 1600 })

    if (report.verdict === 'deferred') throw new Error('unexpected deferred report')
    expect(report.metrics.glareRatio).toBeGreaterThan(0.4)
    expect(report.reasons).toContain('glaring')
  })
})
