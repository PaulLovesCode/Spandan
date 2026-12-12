import { NextResponse } from 'next/server'
import { openApiDocument } from '@/lib/api/openapi'

/** Public contract. No PHI, so it needs no key. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(openApiDocument(), {
    headers: { 'cache-control': 'public, max-age=300' },
  })
}
