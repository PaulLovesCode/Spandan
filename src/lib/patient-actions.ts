'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { writeAudit } from '@/lib/audit'
import { canAccessPath, homeForRole } from '@/lib/routes'
import { withOrg } from '@/lib/scope'
import { getAuthContext } from '@/lib/session'

const patientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  externalRef: z.string().trim().min(1).max(60).nullable(),
  ageYears: z.number().int().min(0).max(130).nullable(),
  sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'UNKNOWN']),
})

function text(formData: FormData, field: string): string {
  const value = formData.get(field)
  return typeof value === 'string' ? value : ''
}

/** T-019: register a patient in the caller's own org. No consent is implied. */
export async function createPatient(formData: FormData): Promise<void> {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  if (!canAccessPath(ctx.role, '/clinic')) redirect(homeForRole(ctx.role))

  const rawAge = text(formData, 'ageYears')
  const parsed = patientSchema.safeParse({
    fullName: text(formData, 'fullName'),
    externalRef: text(formData, 'externalRef') || null,
    ageYears: rawAge === '' ? null : Number(rawAge),
    sex: text(formData, 'sex') || 'UNKNOWN',
  })
  if (!parsed.success) redirect('/clinic?error=invalid')

  const requestHeaders = await headers()
  const ip = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
  const userAgent = requestHeaders.get('user-agent')

  const patient = await withOrg(ctx.orgId, async (tx) => {
    const created = await tx.patient.create({
      data: {
        orgId: ctx.orgId,
        fullName: parsed.data.fullName,
        externalRef: parsed.data.externalRef,
        ageYears: parsed.data.ageYears,
        sex: parsed.data.sex,
        createdBy: ctx.user.id,
      },
      select: { id: true },
    })
    await writeAudit(
      tx,
      { orgId: ctx.orgId, userId: ctx.user.id },
      {
        action: 'patient.create',
        targetType: 'patient',
        targetId: created.id,
        ip,
        userAgent,
      },
    )
    return created
  })

  redirect(`/clinic/patients/${patient.id}`)
}
