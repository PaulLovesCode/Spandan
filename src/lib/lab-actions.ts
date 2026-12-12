'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ApiKeyError, createApiKey, revokeApiKey } from '@/lib/api/keys'
import { can } from '@/lib/policy'
import { canAccessPath, homeForRole } from '@/lib/routes'
import { getAuthContext } from '@/lib/session'
import { createWebhookEndpoint, deleteWebhookEndpoint, WebhookError } from '@/lib/webhook'

async function context() {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/sign-in')
  if (!canAccessPath(ctx.role, '/lab/developer')) redirect(homeForRole(ctx.role))
  if (!can(ctx.role, 'api_key:manage')) redirect(homeForRole(ctx.role))
  return ctx
}

function text(formData: FormData, field: string): string {
  const value = formData.get(field)
  return typeof value === 'string' ? value : ''
}

export type KeyState = { error: string | null; plaintext: string | null; name: string | null }

export async function createKey(_state: KeyState, formData: FormData): Promise<KeyState> {
  const ctx = await context()
  const scopes = formData
    .getAll('scopes')
    .filter((value): value is string => typeof value === 'string')

  try {
    const { plaintext, key } = await createApiKey(ctx.orgId, ctx.user.id, {
      name: text(formData, 'name'),
      scopes,
    })
    revalidatePath('/lab/developer')
    return { error: null, plaintext, name: key.name }
  } catch (error) {
    if (error instanceof ApiKeyError) {
      return {
        error: 'Give the key a name and choose at least one scope.',
        plaintext: null,
        name: null,
      }
    }
    throw error
  }
}

export async function revokeKey(formData: FormData): Promise<void> {
  const ctx = await context()
  try {
    await revokeApiKey(ctx.orgId, text(formData, 'keyId'), ctx.user.id)
  } catch (error) {
    if (!(error instanceof ApiKeyError)) throw error
  }
  revalidatePath('/lab/developer')
}

export async function addWebhook(formData: FormData): Promise<void> {
  const ctx = await context()
  const events = formData
    .getAll('events')
    .filter((value): value is string => typeof value === 'string')
  try {
    await createWebhookEndpoint(ctx.orgId, ctx.user.id, { url: text(formData, 'url'), events })
  } catch (error) {
    if (!(error instanceof WebhookError)) throw error
    redirect('/lab/developer?error=webhook')
  }
  revalidatePath('/lab/developer')
}

export async function removeWebhook(formData: FormData): Promise<void> {
  const ctx = await context()
  try {
    await deleteWebhookEndpoint(ctx.orgId, text(formData, 'endpointId'), ctx.user.id)
  } catch (error) {
    if (!(error instanceof WebhookError)) throw error
  }
  revalidatePath('/lab/developer')
}
