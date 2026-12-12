import { NextResponse } from 'next/server'
import { authenticateApiKey } from '@/lib/api/keys'
import { apiError, apiHeaders, requestIdFrom, UUID } from '@/lib/api/http'
import { getStudyForApi } from '@/lib/api/studies'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const requestId = requestIdFrom(request)
  const auth = await authenticateApiKey(request, 'studies:read')
  if (!auth.ok) return apiError(auth.status, auth.code, requestId)

  const { id } = await params
  if (!UUID.test(id)) return apiError(404, 'not_found', requestId)

  const study = await getStudyForApi(auth.identity.orgId, id, auth.identity.keyId, requestId)
  if (!study) return apiError(404, 'not_found', requestId)

  return NextResponse.json({ data: study }, { headers: apiHeaders(requestId) })
}
