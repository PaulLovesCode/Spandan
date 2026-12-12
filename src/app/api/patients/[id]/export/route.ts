import { NextResponse } from 'next/server'
import { patientExport } from '@/lib/export'
import { can } from '@/lib/policy'
import { getAuthContext } from '@/lib/session'

export const runtime = 'nodejs'

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status })
}

/** T-022: the data principal's copy as one downloadable JSON document. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const ctx = await getAuthContext()
  if (!ctx) return fail(401, 'unauthorised', 'Sign in to export data.')
  if (!can(ctx.role, 'patient:export')) {
    return fail(403, 'forbidden', 'This role cannot export patient data.')
  }

  const { id } = await params
  const data = await patientExport(ctx.orgId, id, {
    subjectUserId: ctx.role === 'CONSUMER' ? ctx.user.id : null,
    actorUserId: ctx.user.id,
  })
  if (!data) return fail(404, 'not_found', 'No such patient for this workspace.')

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // No PHI in the filename: a download list is not a place for a name.
      'content-disposition': 'attachment; filename="spandan-export.json"',
      'cache-control': 'no-store',
    },
  })
}
