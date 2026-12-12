import sharp from 'sharp'
import { assessQuality, type QualityReport } from './assess'

/** Assessment runs on a bounded copy; the stored original keeps full detail. */
const WORKING_LONG_EDGE = 640

export async function assessImage(buffer: Buffer): Promise<QualityReport> {
  const metadata = await sharp(buffer).metadata()
  const longEdge = Math.max(metadata.width ?? 0, metadata.height ?? 0)
  if (longEdge === 0) throw new Error('Image has no dimensions')

  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({
      width: WORKING_LONG_EDGE,
      height: WORKING_LONG_EDGE,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true })

  return assessQuality({ pixels: data, width: info.width, height: info.height, longEdge })
}
