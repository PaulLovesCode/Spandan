import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import {
  ApiKeyError,
  authenticateApiKey,
  createApiKey,
  generateApiKey,
  hashApiKey,
  listApiKeys,
  parseApiKey,
  revokeApiKey,
} from './keys'

const orgA = randomUUID()
const orgB = randomUUID()
const user = randomUUID()

function request(key: string): Request {
  return new Request('http://localhost/api/v1/studies', {
    headers: { authorization: `Bearer ${key}` },
  })
}

beforeAll(async () => {
  await prisma.organisation.createMany({
    data: [
      { id: orgA, name: 'Synthetic Key Lab', type: 'LAB' },
      { id: orgB, name: 'Synthetic Other Lab', type: 'LAB' },
    ],
  })
  await prisma.user.create({
    data: { id: user, name: 'Synthetic Key Admin', email: `keys-${orgA}@example.test` },
  })
})

afterAll(async () => {
  await prisma.organisation.deleteMany({ where: { id: { in: [orgA, orgB] } } })
  await prisma.user.deleteMany({ where: { id: user } })
  await prisma.$disconnect()
})

describe('API key format', () => {
  it('generates a prefixed key and stores only its hash', async () => {
    const generated = generateApiKey()
    expect(generated.plaintext).toMatch(/^spd_[0-9a-f]{12}_[0-9a-f]{48}$/)
    expect(generated.hash).toBe(hashApiKey(generated.plaintext))
    expect(parseApiKey(generated.plaintext)).toEqual({
      prefix: generated.prefix,
      hash: generated.hash,
    })
    expect(parseApiKey('spd_short')).toBeNull()
    expect(parseApiKey(generated.plaintext + '0')).toBeNull()
  })
})

describe('API key authentication', () => {
  it('accepts the key, records use, and never exposes the plaintext', async () => {
    const { plaintext, key } = await createApiKey(orgA, user, {
      name: 'LIS link',
      scopes: ['studies:write', 'studies:read'],
    })

    const stored = await prisma.apiKey.findUniqueOrThrow({ where: { prefix: key.prefix } })
    expect(stored.hash).toBe(hashApiKey(plaintext))
    expect(stored.hash).not.toContain(plaintext)

    const auth = await authenticateApiKey(request(plaintext), 'studies:write')
    expect(auth).toMatchObject({
      ok: true,
      identity: { orgId: orgA, keyId: key.id },
    })

    const after = await prisma.apiKey.findUniqueOrThrow({ where: { id: key.id } })
    expect(after.lastUsedAt).not.toBeNull()
    expect(await listApiKeys(orgA)).toHaveLength(1)
    expect(await listApiKeys(orgB)).toEqual([])
  })

  it('refuses a wrong secret, a missing key, and a revoked key', async () => {
    const { plaintext, key } = await createApiKey(orgA, user, {
      name: 'Revocable',
      scopes: ['studies:read'],
    })

    expect(
      (await authenticateApiKey(request(plaintext.slice(0, -1) + '0'), 'studies:read')).ok,
    ).toBe(false)
    expect(
      (await authenticateApiKey(new Request('http://localhost/api/v1/studies'), 'studies:read')).ok,
    ).toBe(false)

    await revokeApiKey(orgA, key.id, user)
    const revoked = await authenticateApiKey(request(plaintext), 'studies:read')
    expect(revoked).toEqual({ ok: false, status: 401, code: 'unauthorised' })

    // A second revoke is not found; another tenant cannot revoke this key.
    await expect(revokeApiKey(orgA, key.id, user)).rejects.toBeInstanceOf(ApiKeyError)
    await expect(revokeApiKey(orgB, key.id, user)).rejects.toBeInstanceOf(ApiKeyError)
  })

  it('enforces scopes per request', async () => {
    const { plaintext } = await createApiKey(orgA, user, {
      name: 'Read only',
      scopes: ['studies:read'],
    })

    expect(await authenticateApiKey(request(plaintext), 'studies:read')).toMatchObject({ ok: true })
    expect(await authenticateApiKey(request(plaintext), 'studies:write')).toEqual({
      ok: false,
      status: 403,
      code: 'insufficient_scope',
    })
  })

  it('refuses a key with no scopes or no name', async () => {
    await expect(
      createApiKey(orgA, user, { name: '', scopes: ['studies:read'] }),
    ).rejects.toBeInstanceOf(ApiKeyError)
    await expect(
      createApiKey(orgA, user, { name: 'No scopes', scopes: [] }),
    ).rejects.toBeInstanceOf(ApiKeyError)
    await expect(
      createApiKey(orgA, user, { name: 'Bad scope', scopes: ['admin:everything'] }),
    ).rejects.toBeInstanceOf(ApiKeyError)
  })
})
