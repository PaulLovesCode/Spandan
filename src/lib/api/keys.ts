import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { prisma } from '@/lib/db'
import { withOrg } from '@/lib/scope'
import { writeAudit } from '@/lib/audit'

export const API_SCOPES = ['studies:write', 'studies:read'] as const
export type ApiScope = (typeof API_SCOPES)[number]

export type ApiIdentity = { orgId: string; keyId: string; scopes: ApiScope[] }

export type ApiKeySummary = {
  id: string
  name: string
  prefix: string
  scopes: ApiScope[]
  createdAt: Date
  lastUsedAt: Date | null
  revokedAt: Date | null
}

export type KeyAuth =
  | { ok: true; identity: ApiIdentity }
  | { ok: false; status: 401 | 403; code: 'unauthorised' | 'insufficient_scope' }

export class ApiKeyError extends Error {
  constructor(readonly code: 'invalid' | 'not_found') {
    super(code)
    this.name = 'ApiKeyError'
  }
}

/** `spd_<12 hex prefix>_<48 hex secret>`; the prefix only finds the row. */
const FORMAT = /^spd_([0-9a-f]{12})_([0-9a-f]{48})$/

export function isApiScope(value: string): value is ApiScope {
  return (API_SCOPES as readonly string[]).includes(value)
}

/**
 * A high-entropy random key needs no password hash: SHA-256 is enough to make
 * the stored value useless if the table leaks (OWASP API key guidance).
 */
export function hashApiKey(plaintext: string): string {
  return createHash('sha256').update(plaintext).digest('hex')
}

/** The plaintext is returned once; only the prefix and hash are stored. */
export function generateApiKey(): { plaintext: string; prefix: string; hash: string } {
  const prefix = randomBytes(6).toString('hex')
  const secret = randomBytes(24).toString('hex')
  const plaintext = `spd_${prefix}_${secret}`
  return { plaintext, prefix, hash: hashApiKey(plaintext) }
}

export function parseApiKey(raw: string): { prefix: string; hash: string } | null {
  if (!FORMAT.test(raw)) return null
  return { prefix: raw.slice(4, 16), hash: hashApiKey(raw) }
}

function sameHash(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8')
  const b = Buffer.from(right, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Resolves the bearer key before any org context exists, so the lookup filters
 * on the unique prefix and compares the hash in constant time. A revoked key
 * fails on the very next request.
 */
export async function authenticateApiKey(
  request: Request,
  requiredScope: ApiScope,
): Promise<KeyAuth> {
  const header = request.headers.get('authorization') ?? ''
  const raw = /^Bearer\s+(\S+)$/i.exec(header)?.[1]
  const parsed = raw ? parseApiKey(raw) : null
  if (!parsed) return { ok: false, status: 401, code: 'unauthorised' }

  const record = await prisma.apiKey.findUnique({ where: { prefix: parsed.prefix } })
  if (!record || record.revokedAt || !sameHash(parsed.hash, record.hash)) {
    return { ok: false, status: 401, code: 'unauthorised' }
  }

  const scopes = record.scopes.filter(isApiScope)
  if (!scopes.includes(requiredScope)) {
    return { ok: false, status: 403, code: 'insufficient_scope' }
  }

  await prisma.apiKey.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
  return { ok: true, identity: { orgId: record.orgId, keyId: record.id, scopes } }
}

function toSummary(key: {
  id: string
  name: string
  prefix: string
  scopes: string[]
  createdAt: Date
  lastUsedAt: Date | null
  revokedAt: Date | null
}): ApiKeySummary {
  return {
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    scopes: key.scopes.filter(isApiScope),
    createdAt: key.createdAt,
    lastUsedAt: key.lastUsedAt,
    revokedAt: key.revokedAt,
  }
}

export async function createApiKey(
  orgId: string,
  userId: string,
  input: { name: string; scopes: string[] },
): Promise<{ plaintext: string; key: ApiKeySummary }> {
  const name = input.name.trim()
  const scopes = [...new Set(input.scopes)]
  if (name.length < 2 || name.length > 60 || scopes.length === 0 || !scopes.every(isApiScope)) {
    throw new ApiKeyError('invalid')
  }

  const generated = generateApiKey()
  const created = await withOrg(orgId, async (tx) => {
    const key = await tx.apiKey.create({
      data: {
        orgId,
        name,
        prefix: generated.prefix,
        hash: generated.hash,
        scopes,
        createdBy: userId,
      },
    })
    await writeAudit(
      tx,
      { orgId, userId },
      {
        action: 'api_key.create',
        targetType: 'api_key',
        targetId: key.id,
        meta: { name, prefix: generated.prefix, scopes: scopes.join(',') },
      },
    )
    return key
  })

  return { plaintext: generated.plaintext, key: toSummary(created) }
}

export async function listApiKeys(orgId: string): Promise<ApiKeySummary[]> {
  const keys = await withOrg(orgId, (tx) =>
    tx.apiKey.findMany({ where: { orgId }, orderBy: { createdAt: 'desc' } }),
  )
  return keys.map(toSummary)
}

export async function revokeApiKey(orgId: string, keyId: string, userId: string): Promise<void> {
  await withOrg(orgId, async (tx) => {
    const revoked = await tx.apiKey.updateMany({
      where: { id: keyId, orgId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    if (revoked.count === 0) throw new ApiKeyError('not_found')
    await writeAudit(
      tx,
      { orgId, userId },
      { action: 'api_key.revoke', targetType: 'api_key', targetId: keyId },
    )
  })
}
