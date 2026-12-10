import { NextResponse } from 'next/server'
import { getAuthContext } from '@/lib/session'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'
import { signedReadUrl } from '@/lib/storage'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const ctx = await getAuthContext()
  if (!ctx) return NextResponse.json({ error: { code: 'unauthorised' } }, { status: 401 })

  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: { code: 'not_found' } }, { status: 404 })

  const file = await withOrg(ctx.orgId, (tx) =>
    tx.ecgFile.findFirst({ where: { studyId: id, orgId: ctx.orgId } }),
  )
  if (!file) return NextResponse.json({ error: { code: 'not_found' } }, { status: 404 })

  const url = await signedReadUrl(file.storageKey)

  await withOrg(ctx.orgId, (tx) =>
    writeAudit(
      tx,
      { orgId: ctx.orgId, userId: ctx.user.id },
      { action: 'study.read', targetType: 'study', targetId: id },
    ),
  )

  return NextResponse.json({ url, expiresIn: 300 })
}
