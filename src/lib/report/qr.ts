import { renderSVG } from 'uqr'

/**
 * The verification QR on the printed report. Medium error correction keeps it
 * scannable at 30 mm; the URL is short because the token is base64url.
 */
export function provenanceQrSvg(url: string): string {
  return renderSVG(url, { ecc: 'M', border: 2 })
}
