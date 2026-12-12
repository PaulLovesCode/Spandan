import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import type { ApiIdentity } from './keys'
import {
  ApiStudyError,
  getStudyForApi,
  submitStudy,
  type StudyDeps,
  type StudyInput,
} from './studies'

const orgA = randomUUID()
const orgB = randomUUID()
const keyId = randomUUID()
const identityA: ApiIdentity = {
  orgId: orgA,
  keyId,
  scopes: ['studies:write', 'studies:read'],
}

let image = Buffer.alloc(0)
const uploads: string[] = []
const deps: StudyDeps = {
  store: async (key) => {
    uploads.push(key)
  },
  enqueue: async () => undefined,
}

function input(overrides: Partial<StudyInput> = {}): StudyInput {
  return {
    bytes: image,
    patientRef: 'ACC-1001',
    patientName: 'Synthetic Lab Patient',
    ageYears: 47,
    sex: 'female',
    consentVersion: 'v1.0',
    ...overrides,
  }
}

function errorCode(error: unknown): string | null {
  return error instanceof ApiStudyError ? error.code : null
}

beforeAll(async () => {
  image = await sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .png()
    .toBuffer()

  await prisma.organisation.createMany({
    data: [
      { id: orgA, name: 'Synthetic API Lab', type: 'LAB' },
      { id: orgB, name: 'Synthetic API Other Lab', type: 'LAB' },
    ],
  })
})

afterAll(async () => {
  await prisma.organisation.deleteMany({ where: { id: { in: [orgA, orgB] } } })
  await prisma.$disconnect()
})

describe('lab study submission', () => {
  it('creates one study and replays the original response for the same key', async () => {
    const first = await submitStudy(identityA, 'submit-key-0001', input(), 'req-1', deps)
    expect(first).toMatchObject({
      status: 201,
      replayed: false,
      body: { data: { status: 'uploaded', inputType: 'image', report: null } },
    })
    expect(uploads).toHaveLength(1)

    const replay = await submitStudy(identityA, 'submit-key-0001', input(), 'req-2', deps)
    expect(replay.replayed).toBe(true)
    expect(replay.body).toEqual(first.body)

    const counts = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_org', ${orgA}, true)`
      return {
        studies: await tx.ecgStudy.count(),
        patients: await tx.patient.count(),
        consents: await tx.consent.count(),
      }
    })
    expect(counts).toEqual({ studies: 1, patients: 1, consents: 1 })

    // A different key for the same patient reuses the patient row.
    const second = await submitStudy(identityA, 'submit-key-0002', input(), 'req-3', deps)
    expect(second.body.data.id).not.toBe(first.body.data.id)
    const patientCount = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_org', ${orgA}, true)`
      return tx.patient.count()
    })
    expect(patientCount).toBe(1)

    // The stored file was already sanitised before the stub saw it.
    expect(uploads.every((key) => /^[0-9a-f-]{36}\.jpg$/.test(key))).toBe(true)
  }, 60_000)

  it('rejects a reused key with a different request body', async () => {
    await submitStudy(
      identityA,
      'submit-key-1000',
      input({ patientRef: 'ACC-2002' }),
      'req-4',
      deps,
    )
    await expect(
      submitStudy(identityA, 'submit-key-1000', input({ patientRef: 'ACC-2003' }), 'req-5', deps),
    ).rejects.toSatisfy((error) => errorCode(error) === 'idempotency_conflict')
  }, 60_000)

  it('releases the key when the attempt fails', async () => {
    await expect(
      submitStudy(
        identityA,
        'submit-key-2000',
        input({ bytes: Buffer.from('not an ecg') }),
        'r',
        deps,
      ),
    ).rejects.toSatisfy((error) => errorCode(error) === 'unsupported_format')

    const retried = await submitStudy(identityA, 'submit-key-2000', input(), 'r', deps)
    expect(retried.replayed).toBe(false)
  }, 60_000)

  it('validates the required fields before touching storage', async () => {
    await expect(
      submitStudy(identityA, 'submit-key-3000', input({ consentVersion: '' }), 'r', deps),
    ).rejects.toSatisfy((error) => errorCode(error) === 'invalid')
    await expect(
      submitStudy(identityA, 'submit-key-3000', input({ patientRef: 'bad ref!' }), 'r', deps),
    ).rejects.toSatisfy((error) => errorCode(error) === 'invalid')
    await expect(submitStudy(identityA, 'short', input(), 'r', deps)).rejects.toSatisfy(
      (error) => errorCode(error) === 'idempotency_required',
    )
  }, 60_000)

  it('never returns another tenant’s study', async () => {
    const created = await submitStudy(identityA, 'submit-key-4000', input(), 'r', deps)
    const id = created.body.data.id

    expect(await getStudyForApi(orgA, id, keyId, 'r')).toMatchObject({ id, status: 'uploaded' })
    expect(await getStudyForApi(orgB, id, keyId, 'r')).toBeNull()
    expect(await getStudyForApi(orgB, randomUUID(), keyId, 'r')).toBeNull()
  }, 60_000)
})
