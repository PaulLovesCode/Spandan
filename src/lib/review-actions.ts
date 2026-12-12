'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  claimReview,
  decideReview,
  releaseReview,
  reopenReview,
  ReviewError,
  setRegistrationNumber,
} from '@/lib/review'
import { canAccessPath, homeForRole } from '@/lib/routes'
import { getAuthContext } from '@/lib/session'

async function context() {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  if (!canAccessPath(ctx.role, '/review')) redirect(homeForRole(ctx.role))
  const requestHeaders = await headers()
  return {
    ctx,
    actor: {
      userId: ctx.user.id,
      ip: requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      userAgent: requestHeaders.get('user-agent'),
    },
  }
}

function text(formData: FormData, field: string): string {
  const value = formData.get(field)
  return typeof value === 'string' ? value : ''
}

/** Only same-site `/review` paths can be used as a post-action destination. */
function reviewPath(value: string): string {
  return value.startsWith('/review') && !value.startsWith('//') ? value : '/review'
}

function code(error: unknown): string | null {
  if (error instanceof ReviewError) return error.code
  return null
}

export async function claimCase(formData: FormData): Promise<void> {
  const { ctx, actor } = await context()
  const runId = text(formData, 'runId')
  try {
    await claimReview(ctx.orgId, runId, actor)
  } catch (error) {
    const failure = code(error)
    if (!failure) throw error
    redirect(`/review/${runId}?error=${failure}`)
  }
  redirect(`/review/${runId}`)
}

export async function releaseCase(formData: FormData): Promise<void> {
  const { ctx, actor } = await context()
  const runId = text(formData, 'runId')
  try {
    await releaseReview(ctx.orgId, text(formData, 'reportId'), actor)
  } catch (error) {
    const failure = code(error)
    if (!failure) throw error
    redirect(`/review/${runId}?error=${failure}`)
  }
  redirect(`/review/${runId}`)
}

export async function submitDecision(formData: FormData): Promise<void> {
  const { ctx, actor } = await context()
  const runId = text(formData, 'runId')
  const action = text(formData, 'action')
  if (action !== 'VERIFY' && action !== 'OVERRIDE' && action !== 'REJECT') {
    redirect(`/review/${runId}?error=invalid`)
  }
  try {
    await decideReview(ctx.orgId, runId, actor, {
      action,
      notes: text(formData, 'notes'),
      triageLevel:
        action === 'OVERRIDE'
          ? (text(formData, 'triageLevel') as 'red' | 'amber' | 'green' | 'unknown')
          : undefined,
      nextStep: action === 'OVERRIDE' ? text(formData, 'nextStep') : undefined,
    })
  } catch (error) {
    const failure = code(error)
    if (!failure) throw error
    redirect(`/review/${runId}?error=${failure}`)
  }
  redirect(`/review/${runId}`)
}

export async function reopenCase(formData: FormData): Promise<void> {
  const { ctx, actor } = await context()
  if (ctx.role !== 'ADMIN') redirect('/review')
  const runId = text(formData, 'runId')
  try {
    await reopenReview(ctx.orgId, text(formData, 'reportId'), actor)
  } catch (error) {
    const failure = code(error)
    if (!failure) throw error
    redirect(`/review/${runId}?error=${failure}`)
  }
  redirect(`/review/${runId}`)
}

export async function saveRegistration(formData: FormData): Promise<void> {
  const { ctx, actor } = await context()
  const next = reviewPath(text(formData, 'next'))
  try {
    await setRegistrationNumber(ctx.orgId, ctx.user.id, text(formData, 'registrationNumber'), actor)
  } catch (error) {
    const failure = code(error)
    if (!failure) throw error
    redirect(`${next}?error=${failure}`)
  }
  redirect(next)
}
