/**
 * Quality-gate thresholds. Placeholders: calibrated on synthetic fixtures only.
 * A real capture set plus cardiologist sign-off is required before launch
 * (docs/DECISIONS.md, docs/ARCHITECTURE.md §6).
 */
export const QUALITY_THRESHOLDS = {
  /** Long edge of the original image, in pixels. */
  minLongEdge: 1200,
  /** Laplacian variance below this means the image has no readable edges. */
  minBlurVariance: 120,
  /** Projection-profile estimate; beyond this the text lines are tilted. */
  maxSkewDegrees: 5,
  /** Fraction of 32px blocks with no ink and clipped white; JPEG ringing
   * around edges does not fill a whole block, a real glare patch does. */
  maxGlareRatio: 0.02,
  /** Below this pixel spread the page is blank, not unreadable. */
  blankStdDev: 10,
  /** Pixels darker than this count as ink. */
  inkThreshold: 160,
  /** A block whose darkest pixel is at or above this is clipped white. */
  glareThreshold: 250,
} as const
