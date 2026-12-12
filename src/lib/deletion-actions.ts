'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { cancelDeletion, DeletionError, requestDeletion } from '@/lib/deletion'
import { can } from '@/lib/policy'
import { getAuthContext } from '@/lib/session'

const RETURN_TO = /^(\/consumer|\/clinic\/patients\/[0-9a-f-]{36})$/

const requestSchema = z.object({
  patientId: z.uuid(),
  returnTo: z.string().regex(RETURN_TO),
  confirm: z.literal('on'),
})

const cancelSchema = z.object({
  requestId: z.uuid(),
  returnTo: z.string().regex(RETURN_TO),
})

function fail(returnTo: string, code: string): never {
  redirect(`${returnTo}?error=${code}`)
}

export async function requestPatientDeletion(formData: FormData): Promise<void> {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  if (!can(ctx.role, 'patient:delete')) redirect('/')

  const parsed = requestSchema.safeParse({
    patientId: formData.get('patientId'),
    returnTo: formData.get('returnTo'),
    confirm: formData.get('confirm'),
  })
  const returnTo =
    typeof formData.get('returnTo') === 'string' ? String(formData.get('returnTo')) : ''
  if (!parsed.success || !RETURN_TO.test(returnTo)) fail('/consumer', 'invalid')

  try {
    await requestDeletion({
      orgId: ctx.orgId,
      patientId: parsed.data.patientId,
      subjectUserId: ctx.role === 'CONSUMER' ? ctx.user.id : null,
      requestedBy: ctx.user.id,
    })
  } catch (error) {
    if (error instanceof DeletionError) fail(parsed.data.returnTo, error.code)
    throw error
  }

  revalidatePath(parsed.data.returnTo)
  redirect(`${parsed.data.returnTo}?notice=deletion-requested`)
}

export async function cancelPatientDeletion(formData: FormData): Promise<void> {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  if (!can(ctx.role, 'patient:delete')) redirect('/')

  const parsed = cancelSchema.safeParse({
    requestId: formData.get('requestId'),
    returnTo: formData.get('returnTo'),
  })
  if (!parsed.success) fail('/consumer', 'invalid')

  try {
    await cancelDeletion(ctx.orgId, parsed.data.requestId, ctx.user.id)
  } catch (error) {
    if (error instanceof DeletionError) fail(parsed.data.returnTo, error.code)
    throw error
  }

  revalidatePath(parsed.data.returnTo)
  redirect(`${parsed.data.returnTo}?notice=deletion-cancelled`)
}
