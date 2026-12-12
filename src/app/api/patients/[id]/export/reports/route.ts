import { NextResponse } from 'next/server'
import { PDFDocument } from 'pdf-lib'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'
import { patientReportRuns } from '@/lib/export'
import type { ReportPayload } from '@/lib/report/payload'
import { can } from '@/lib/policy'
import { buildReportArtifacts } from '@/lib/report/artifact'
import { reviewCase } from '@/lib/review'
import { getAuthContext } from '@/lib/session'

export const runtime = 'nodejs'
/** A 50-report export launches one browser and renders each report; allow it time. */
export const maxDuration = 120

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status })
}

/**
 * T-022: every report for one patient, merged into a single PDF. Reports keep
 * their own provenance QR; an unverified report still carries the unverified
 * label on the page.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const ctx = await getAuthContext()
  if (!ctx) return fail(401, 'unauthorised', 'Sign in to export reports.')
  if (!can(ctx.role, 'patient:export')) {
    return fail(403, 'forbidden', 'This role cannot export patient data.')
  }

  const { id } = await params
  const runs = await patientReportRuns(ctx.orgId, id)
  if (runs.length === 0) {
    return fail(404, 'no_reports', 'This patient has no reports to export yet.')
  }

  const secret = process.env.REPORT_TOKEN_SECRET ?? ''
  if (secret.length < 32) {
    // Fail closed: a short secret makes the public QR capability guessable.
    console.error('[export] REPORT_TOKEN_SECRET is missing or too short')
    return fail(503, 'unavailable', 'Report export is not configured.')
  }

  const payloads: ReportPayload[] = []
  for (const run of runs) {
    const review = await reviewCase(ctx.orgId, run.runId, ctx.user.id)
    if (review) payloads.push(review.displayPayload)
  }

  const artifacts = await buildReportArtifacts(payloads, {
    secret,
    origin: new URL(request.url).origin,
  })

  const merged = await PDFDocument.create()
  let pages = 0
  for (const artifact of artifacts) {
    if (!artifact.pdf.ok) continue
    const document = await PDFDocument.load(artifact.pdf.body)
    const copied = await merged.copyPages(document, document.getPageIndices())
    for (const page of copied) merged.addPage(page)
    pages += copied.length
  }
  if (pages === 0) return fail(503, 'render_failed', 'Reports could not be rendered. Retry.')

  await withOrg(ctx.orgId, (tx) =>
    writeAudit(
      tx,
      { orgId: ctx.orgId, userId: ctx.user.id },
      {
        action: 'patient.export',
        targetType: 'patient',
        targetId: id,
        meta: { reports: pages, format: 'pdf' },
      },
    ),
  )

  return new NextResponse(new Uint8Array(await merged.save()), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': 'attachment; filename="spandan-reports.pdf"',
      'cache-control': 'no-store',
    },
  })
}
