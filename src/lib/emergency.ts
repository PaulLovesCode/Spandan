import { writeAudit, type AuditActor } from './audit'
import { withOrg } from './scope'

export type EmergencyAcknowledgement = {
  level: 'red'
  reasonCodes: string[]
  ruleVersion: string
}

/**
 * Dismissing the emergency interstitial is an explicit, recorded act. There is
 * no path that clears the screen without writing this row: the component has no
 * close button, and the database trigger keeps the row from being edited or
 * deleted (docs/TASKS.md T-015).
 */
export async function recordEmergencyAcknowledgement(
  actor: AuditActor,
  studyId: string,
  acknowledgement: EmergencyAcknowledgement,
): Promise<{ ok: true } | { ok: false; error: 'not_found' }> {
  const orgId = actor.orgId
  if (!orgId) return { ok: false, error: 'not_found' }

  return withOrg(orgId, async (tx) => {
    const study = await tx.ecgStudy.findFirst({
      where: { id: studyId, orgId },
      select: { id: true },
    })
    if (!study) return { ok: false as const, error: 'not_found' as const }

    await writeAudit(tx, actor, {
      action: 'emergency.acknowledged',
      targetType: 'ecg_study',
      targetId: study.id,
      // Structural facts only: no names, no report text.
      meta: {
        level: acknowledgement.level,
        reasonCodes: acknowledgement.reasonCodes.join(','),
        ruleVersion: acknowledgement.ruleVersion,
      },
    })
    return { ok: true as const }
  })
}

export function isEmergencyAcknowledged(
  orgId: string,
  userId: string | null,
  studyId: string,
): Promise<boolean> {
  return withOrg(orgId, async (tx) => {
    const event = await tx.auditEvent.findFirst({
      where: {
        orgId,
        action: 'emergency.acknowledged',
        targetId: studyId,
        ...(userId ? { actorUserId: userId } : {}),
      },
      select: { id: true },
    })
    return event !== null
  })
}
