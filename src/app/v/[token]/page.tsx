import { notFound } from 'next/navigation'
import { ProvenanceView } from '@/components/report/provenance-view'
import { readProvenance } from '@/lib/report/provenance'

// The token is the capability and is checked per request; never cache it.
export const dynamic = 'force-dynamic'

export default async function VerifyReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const secret = process.env.REPORT_TOKEN_SECRET
  const record = secret ? readProvenance(token, secret) : null
  if (!record) notFound()
  return <ProvenanceView record={record} />
}
