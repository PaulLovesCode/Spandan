import type { ReportPayload } from './payload'
import type { ReportPdf } from './pdf'
import { payloadHash } from './hash'
import { reportPdf } from './pdf'
import { provenanceQrSvg } from './qr'
import { provenanceUrl, signProvenance } from './provenance'

export type ReportArtifact = {
  /** The signed QR token. Persist it with the report; it is the public capability. */
  token: string
  verificationUrl: string
  qrSvg: string
  pdf: ReportPdf
}

/**
 * T-017: one report in, one printable artifact out. The signed provenance
 * record never contains clinical content — only the report id, status,
 * reviewer (for a verified report), and a hash of the payload.
 */
export async function buildReportArtifact(
  payload: ReportPayload,
  { secret, origin }: { secret: string; origin: string },
): Promise<ReportArtifact> {
  const verified = payload.meta.status === 'verified'
  const token = signProvenance(
    {
      reportId: payload.meta.reportId,
      issuedAt: payload.meta.generatedAt,
      status: payload.meta.status,
      reviewerName: verified ? (payload.review?.reviewerName ?? null) : null,
      reviewerRegNo: verified ? (payload.review?.reviewerRegNo ?? null) : null,
      payloadHash: payloadHash(payload),
    },
    secret,
  )
  const verificationUrl = provenanceUrl(origin, token)
  const qrSvg = provenanceQrSvg(verificationUrl)
  return {
    token,
    verificationUrl,
    qrSvg,
    pdf: await reportPdf(payload, verificationUrl, qrSvg),
  }
}
