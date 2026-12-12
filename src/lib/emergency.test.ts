import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from './db'
import { withOrg } from './scope'
import {
  EMERGENCY_COPY,
  EMERGENCY_COPY_REVIEW,
  LAUNCH_LOCALES,
  emergencyCopy,
} from './emergency-copy'
import { isEmergencyAcknowledged, recordEmergencyAcknowledgement } from './emergency'

const COMPLIANCE_TEXT =
  "Possible emergency. Call 108 or go to the nearest emergency department now. Do not wait for a doctor's appointment."

const orgId = randomUUID()
let studyId = ''

describe('emergency copy', () => {
  it('reproduces the compliance sentence verbatim', () => {
    expect(EMERGENCY_COPY.en.message).toBe(COMPLIANCE_TEXT)
    expect(EMERGENCY_COPY_REVIEW.en).toBe('approved')
  })

  it('has copy for every launch locale and always includes 108', () => {
    for (const locale of LAUNCH_LOCALES) {
      const copy = EMERGENCY_COPY[locale]
      expect(copy.title.length).toBeGreaterThan(0)
      expect(copy.acknowledge.length).toBeGreaterThan(0)
      expect(copy.message).toContain('108')
    }
  })

  it('marks translations as draft until sign-off', () => {
    for (const locale of LAUNCH_LOCALES.filter((value) => value !== 'en')) {
      expect(EMERGENCY_COPY_REVIEW[locale]).toBe('draft')
    }
  })

  it('falls back to English for an unknown locale', () => {
    expect(emergencyCopy('fr').locale).toBe('en')
  })
})

describe('emergency acknowledgement', () => {
  beforeAll(async () => {
    await prisma.organisation.create({ data: { id: orgId, name: 'Emergency', type: 'CLINIC' } })
    studyId = await withOrg(orgId, async (tx) => {
      const patient = await tx.patient.create({ data: { orgId, fullName: 'Synthetic Patient' } })
      const consent = await tx.consent.create({
        data: {
          orgId,
          patientId: patient.id,
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'test' },
        },
      })
      const study = await tx.ecgStudy.create({
        data: { orgId, patientId: patient.id, consentId: consent.id, inputType: 'PDF' },
      })
      return study.id
    })
  })

  afterAll(async () => {
    await prisma.organisation.deleteMany({ where: { id: orgId } })
    await prisma.$disconnect()
  })

  it('writes an append-only audit row and is then acknowledged', async () => {
    await expect(isEmergencyAcknowledged(orgId, null, studyId)).resolves.toBe(false)

    const result = await recordEmergencyAcknowledgement({ orgId, userId: null }, studyId, {
      level: 'red',
      reasonCodes: ['stemi_pattern'],
      ruleVersion: '2026-12-12.1',
    })
    expect(result).toEqual({ ok: true })

    const row = await withOrg(orgId, (tx) =>
      tx.auditEvent.findFirstOrThrow({ where: { action: 'emergency.acknowledged' } }),
    )
    expect(row.targetId).toBe(studyId)
    expect(row.targetType).toBe('ecg_study')
    expect(row.meta).toMatchObject({ level: 'red', reasonCodes: 'stemi_pattern' })

    await expect(isEmergencyAcknowledged(orgId, null, studyId)).resolves.toBe(true)
  })

  it('refuses a study from another org and writes nothing', async () => {
    const otherOrg = randomUUID()
    await prisma.organisation.create({
      data: { id: otherOrg, name: 'Other', type: 'CLINIC' },
    })
    await expect(
      recordEmergencyAcknowledgement({ orgId: otherOrg, userId: null }, studyId, {
        level: 'red',
        reasonCodes: ['stemi_pattern'],
        ruleVersion: '2026-12-12.1',
      }),
    ).resolves.toEqual({ ok: false, error: 'not_found' })

    const rows = await withOrg(otherOrg, (tx) => tx.auditEvent.count())
    expect(rows).toBe(0)
    await prisma.organisation.deleteMany({ where: { id: otherOrg } })
  })
})
