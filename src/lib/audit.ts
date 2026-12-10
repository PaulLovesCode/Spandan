import type { ScopedTx } from './scope'

export type AuditActor = { orgId: string | null; userId: string | null }

export type AuditInput = {
  action: string
  targetType: string
  targetId?: string
  /** Structural facts only. Never names, emails, phone numbers, or report text. */
  meta?: Record<string, string | number | boolean>
  ip?: string | null
  userAgent?: string | null
}

/**
 * Append-only writer. The database trigger rejects UPDATE and DELETE, so
 * corrections are new rows, never edits.
 */
export async function writeAudit(
  tx: ScopedTx,
  actor: AuditActor,
  event: AuditInput,
): Promise<void> {
  await tx.auditEvent.create({
    data: {
      orgId: actor.orgId,
      actorUserId: actor.userId,
      actorType: actor.userId ? 'user' : 'system',
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId ?? null,
      meta: event.meta ?? {},
      ip: event.ip ?? null,
      userAgent: event.userAgent ?? null,
    },
  })
}
