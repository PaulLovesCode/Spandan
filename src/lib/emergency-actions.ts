'use server'

import { z } from 'zod'
import { recordEmergencyAcknowledgement } from './emergency'
import { getAuthContext } from './session'

const inputSchema = z.object({
  studyId: z.string().min(1).max(64),
  reasonCodes: z.array(z.string().min(1).max(64)).max(20),
  ruleVersion: z.string().min(1).max(32),
})

export type AcknowledgeResult = { ok: true } | { ok: false; error: string }

/** The only way to dismiss the emergency interstitial. Never a client-only state. */
export async function acknowledgeEmergency(input: unknown): Promise<AcknowledgeResult> {
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid_input' }

  const context = await getAuthContext()
  if (!context) return { ok: false, error: 'unauthenticated' }

  const result = await recordEmergencyAcknowledgement(
    { orgId: context.orgId, userId: context.user.id },
    parsed.data.studyId,
    {
      level: 'red',
      reasonCodes: parsed.data.reasonCodes,
      ruleVersion: parsed.data.ruleVersion,
    },
  )
  return result.ok ? { ok: true } : { ok: false, error: result.error }
}
