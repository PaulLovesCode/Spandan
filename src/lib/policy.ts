import type { Role } from './roles'

/**
 * Single authorisation matrix. Every route, server action, and API handler asks
 * this module — no ad-hoc role checks elsewhere (docs/ARCHITECTURE.md §7).
 */
export const ACTIONS = [
  'patient:create',
  'patient:read',
  'patient:export',
  'patient:delete',
  'study:create',
  'study:read',
  'report:read',
  'report:verify',
  'org:manage',
  'api_key:manage',
  'audit:read',
] as const

export type Action = (typeof ACTIONS)[number]

const MATRIX: Record<Role, readonly Action[]> = {
  CONSUMER: [
    'patient:create',
    'patient:read',
    'patient:export',
    'patient:delete',
    'study:create',
    'study:read',
    'report:read',
  ],
  CLINIC_DOCTOR: [
    'patient:create',
    'patient:read',
    'patient:export',
    'patient:delete',
    'study:create',
    'study:read',
    'report:read',
  ],
  LAB_OPERATOR: ['study:create', 'study:read', 'report:read'],
  LAB_ADMIN: [
    'patient:create',
    'patient:read',
    'patient:export',
    'patient:delete',
    'study:create',
    'study:read',
    'report:read',
    'org:manage',
    'api_key:manage',
    'audit:read',
  ],
  CARDIOLOGIST: ['study:read', 'report:read', 'report:verify'],
  ADMIN: [...ACTIONS],
}

export class PolicyError extends Error {
  readonly code = 'forbidden'
  constructor(
    readonly role: Role | undefined,
    readonly action: Action,
  ) {
    super(`Role ${role ?? 'anonymous'} cannot ${action}`)
    this.name = 'PolicyError'
  }
}

export function can(role: Role | undefined, action: Action): boolean {
  if (!role) return false
  return MATRIX[role].includes(action)
}

export function assertCan(role: Role | undefined, action: Action): void {
  if (!can(role, action)) throw new PolicyError(role, action)
}

export class TenantError extends Error {
  readonly code = 'not_found'
  constructor() {
    super('Resource not found')
    this.name = 'TenantError'
  }
}

/**
 * Cross-tenant access returns "not found", never "forbidden": a 403 would
 * confirm that the record exists in another organisation.
 */
export function assertSameOrg(sessionOrgId: string, resourceOrgId: string): void {
  if (sessionOrgId !== resourceOrgId) throw new TenantError()
}
