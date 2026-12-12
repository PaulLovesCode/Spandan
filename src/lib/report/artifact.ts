import type { ReportPayload } from './payload'
import type { ReportPdf } from './pdf'
import { payloadHash } from './hash'
import { reportPdf, reportPdfs } from './pdf'
import { provenanceQrSvg } from './qr'
import { provenanceUrl, signProvenance } from './provenance'

export type ReportArtifact = {
  /** The signed QR token. Persist it with the report; it is the public capability. */
  token: string
  verificationUrl: string
  qrSvg: string
  pdf: ReportPdf
}

const RENDER_FAILED: ReportPdf = { ok: false, error: 'render_failed' }

function sign(payload: ReportPayload, { secret, origin }: { secret: string; origin: string }) {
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
  return { token, verificationUrl, qrSvg: provenanceQrSvg(verificationUrl) }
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
  const signed = sign(payload, { secret, origin })
  return { ...signed, pdf: await reportPdf(payload, signed.verificationUrl, signed.qrSvg) }
}

/** T-022: the same artifact for many reports, with one Chromium launch. */
export async function buildReportArtifacts(
  payloads: ReportPayload[],
  { secret, origin }: { secret: string; origin: string },
): Promise<ReportArtifact[]> {
  const items = payloads.map((payload) => ({ payload, ...sign(payload, { secret, origin }) }))
  const pdfs = await reportPdfs(
    items.map((item) => ({
      payload: item.payload,
      verificationUrl: item.verificationUrl,
      qrSvg: item.qrSvg,
    })),
  )
  return items.map((item, index) => ({
    token: item.token,
    verificationUrl: item.verificationUrl,
    qrSvg: item.qrSvg,
    pdf: pdfs[index] ?? RENDER_FAILED,
  }))
}
