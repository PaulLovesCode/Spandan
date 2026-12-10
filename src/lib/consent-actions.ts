'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getAuthContext } from '@/lib/session'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'
import { CURRENT_CONSENT_VERSION } from '@/lib/consent'

const grantSchema = z.object({
  purpose: z.enum(['ANALYSIS', 'RESEARCH']),
  agree: z.literal('on'),
})

const withdrawSchema = z.object({ consentId: z.uuid() })

function consentError(code: string): never {
  redirect(`/consumer/consent?error=${code}`)
}

export async function grantConsent(formData: FormData): Promise<void> {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')

  const parsed = grantSchema.safeParse({
    purpose: formData.get('purpose'),
    agree: formData.get('agree'),
  })
  if (!parsed.success) consentError('required')

  const requestHeaders = await headers()
  const ip = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
  const userAgent = requestHeaders.get('user-agent')

  await withOrg(ctx.orgId, async (tx) => {
    const active = await tx.consent.findFirst({
      where: {
        orgId: ctx.orgId,
        subjectUserId: ctx.user.id,
        purpose: parsed.data.purpose,
        withdrawnAt: null,
      },
    })
    if (active) return

    const consent = await tx.consent.create({
      data: {
        orgId: ctx.orgId,
        subjectUserId: ctx.user.id,
        purpose: parsed.data.purpose,
        version: CURRENT_CONSENT_VERSION,
        evidence: { ip, userAgent, textVersion: CURRENT_CONSENT_VERSION },
      },
    })
    await writeAudit(
      tx,
      { orgId: ctx.orgId, userId: ctx.user.id },
      {
        action: 'consent.grant',
        targetType: 'consent',
        targetId: consent.id,
        meta: { purpose: parsed.data.purpose, version: CURRENT_CONSENT_VERSION },
        ip,
        userAgent,
      },
    )
  })

  redirect('/consumer')
}

export async function withdrawConsent(formData: FormData): Promise<void> {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')

  const parsed = withdrawSchema.safeParse({ consentId: formData.get('consentId') })
  if (!parsed.success) consentError('invalid')

  const requestHeaders = await headers()
  const ip = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
  const userAgent = requestHeaders.get('user-agent')

  const withdrawn = await withOrg(ctx.orgId, async (tx) => {
    const consent = await tx.consent.findFirst({
      where: { id: parsed.data.consentId, orgId: ctx.orgId, subjectUserId: ctx.user.id },
    })
    if (!consent || consent.withdrawnAt) return null

    await tx.consent.update({
      where: { id: consent.id },
      data: { withdrawnAt: new Date() },
    })
    await writeAudit(
      tx,
      { orgId: ctx.orgId, userId: ctx.user.id },
      {
        action: 'consent.withdraw',
        targetType: 'consent',
        targetId: consent.id,
        meta: { purpose: consent.purpose, version: consent.version },
        ip,
        userAgent,
      },
    )
    return consent
  })

  if (!withdrawn) consentError('not_found')
}
