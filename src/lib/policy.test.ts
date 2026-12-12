import { describe, expect, it } from 'vitest'
import { ACTIONS, assertCan, assertSameOrg, can, PolicyError, TenantError } from './policy'
import { ROLES, type Role } from './roles'

describe('policy', () => {
  it('denies anonymous callers every action', () => {
    for (const action of ACTIONS) expect(can(undefined, action)).toBe(false)
  })

  it('matches the declared matrix for every role and action', () => {
    const allowed: Record<Role, string[]> = {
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

    for (const role of ROLES) {
      for (const action of ACTIONS) {
        expect(can(role, action), `${role} × ${action}`).toBe(allowed[role].includes(action))
      }
    }
  })

  it('never lets a non-reviewer verify a report', () => {
    for (const role of ROLES.filter((r) => r !== 'CARDIOLOGIST' && r !== 'ADMIN')) {
      expect(() => assertCan(role, 'report:verify')).toThrow(PolicyError)
    }
  })

  it('treats cross-tenant access as not found', () => {
    expect(() => assertSameOrg('org-a', 'org-a')).not.toThrow()
    expect(() => assertSameOrg('org-a', 'org-b')).toThrow(TenantError)
  })
})
