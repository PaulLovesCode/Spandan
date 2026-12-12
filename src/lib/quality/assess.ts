import { QUALITY_THRESHOLDS as T } from './config'

export type QualityReason = 'low_resolution' | 'blank_page' | 'blurry' | 'skewed' | 'glaring'

export type QualityMetrics = {
  longEdge: number
  width: number
  height: number
  blurVariance: number
  skewDegrees: number
  glareRatio: number
  inkRatio: number
}

export type QualityReport =
  | { verdict: 'ok' | 'retake'; reasons: QualityReason[]; metrics: QualityMetrics }
  | { verdict: 'deferred'; reason: string }

/**
 * Measures a single downsampled grayscale page. Pure and deterministic: no
 * I/O, no decoding. Reasons are codes, never a bare boolean, so the UI can
 * explain exactly what to fix.
 */
export function assessQuality(input: {
  pixels: Uint8Array
  width: number
  height: number
  longEdge: number
}): QualityReport {
  const { pixels, width, height, longEdge } = input
  if (pixels.length !== width * height) throw new Error('Pixel buffer does not match dimensions')

  let sum = 0
  let sumSq = 0
  let ink = 0
  for (const value of pixels) {
    sum += value
    sumSq += value * value
    if (value < T.inkThreshold) ink += 1
  }
  const count = pixels.length
  const mean = sum / count
  const stdDev = Math.sqrt(Math.max(0, sumSq / count - mean * mean))
  const inkRatio = ink / count
  const glareRatio = clippedBlockRatio(pixels, width, height)

  const reasons: QualityReason[] = []
  if (longEdge < T.minLongEdge) reasons.push('low_resolution')

  const blank = stdDev < T.blankStdDev
  const blurVariance = laplacianVariance(pixels, width, height)
  const skewDegrees = blank || inkRatio === 0 ? 0 : estimateSkew(pixels, width, height)
  if (blank) {
    reasons.push('blank_page')
  } else {
    if (blurVariance < T.minBlurVariance) reasons.push('blurry')
    if (skewDegrees !== 0 && Math.abs(skewDegrees) > T.maxSkewDegrees) reasons.push('skewed')
    if (glareRatio > T.maxGlareRatio) reasons.push('glaring')
  }

  return {
    verdict: reasons.length === 0 ? 'ok' : 'retake',
    reasons,
    metrics: {
      longEdge,
      width,
      height,
      blurVariance,
      skewDegrees,
      glareRatio,
      inkRatio,
    },
  }
}

/**
 * Fraction of 32px blocks with no ink and clipped white. A glare patch fills
 * whole blocks; JPEG ringing around dark lines does not.
 */
function clippedBlockRatio(pixels: Uint8Array, width: number, height: number): number {
  const block = 32
  let blocks = 0
  let clipped = 0
  for (let top = 0; top + block <= height; top += block) {
    for (let left = 0; left + block <= width; left += block) {
      blocks += 1
      let darkest = 255
      for (let y = top; y < top + block; y += 1) {
        for (let x = left; x < left + block; x += 1) {
          const value = pixels[y * width + x]!
          if (value < darkest) darkest = value
        }
      }
      if (darkest >= T.glareThreshold) clipped += 1
    }
  }
  return blocks === 0 ? 0 : clipped / blocks
}

function laplacianVariance(pixels: Uint8Array, width: number, height: number): number {
  let sum = 0
  let sumSq = 0
  let n = 0
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x
      const lap =
        4 * pixels[i]! - pixels[i - 1]! - pixels[i + 1]! - pixels[i - width]! - pixels[i + width]!
      sum += lap
      sumSq += lap * lap
      n += 1
    }
  }
  if (n === 0) return 0
  const mean = sum / n
  return sumSq / n - mean * mean
}

/**
 * Projection-profile skew: the angle at which ink rows are most sharply
 * stacked. Coarse (1 degree) but enough to reject a tilted photo.
 */
function estimateSkew(pixels: Uint8Array, width: number, height: number): number {
  const step = Math.max(1, Math.round(Math.max(width, height) / 320))
  const binSize = 2
  const bins = Math.ceil((width + height) / binSize) + 2
  let bestAngle = 0
  let bestScore = -1

  for (let angle = -10; angle <= 10; angle += 1) {
    const radians = (angle * Math.PI) / 180
    const sin = Math.sin(radians)
    const cos = Math.cos(radians)
    const histogram = new Float64Array(bins)
    let ink = 0
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (pixels[y * width + x]! >= T.inkThreshold) continue
        const bin = Math.round((x * sin + y * cos) / binSize)
        if (bin >= 0 && bin < bins) {
          histogram[bin]! += 1
          ink += 1
        }
      }
    }
    if (ink === 0) return 0

    let sum = 0
    let sumSq = 0
    for (const value of histogram) {
      sum += value
      sumSq += value * value
    }
    const score = sumSq / bins - (sum / bins) ** 2
    if (score > bestScore) {
      bestScore = score
      bestAngle = angle
    }
  }
  return bestAngle
}
