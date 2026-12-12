import { describe, expect, it } from 'vitest'
import { canAccessPath, homeForRole, PROTECTED_ROUTES } from './routes'
import { ROLES, type Role } from './roles'

const EXPECTED: Record<Role, (keyof typeof PROTECTED_ROUTES)[]> = {
  CONSUMER: ['/consumer'],
  CLINIC_DOCTOR: ['/clinic'],
  LAB_OPERATOR: ['/lab'],
  LAB_ADMIN: ['/clinic', '/lab', '/lab/developer'],
  CARDIOLOGIST: ['/review'],
  ADMIN: ['/clinic', '/lab', '/lab/developer', '/review', '/consumer', '/admin'],
}

describe('route access', () => {
  it('matches the matrix for every role and route', () => {
    for (const role of ROLES) {
      for (const path of Object.keys(PROTECTED_ROUTES) as (keyof typeof PROTECTED_ROUTES)[]) {
        expect(canAccessPath(role, path), `${role} × ${path}`).toBe(EXPECTED[role].includes(path))
      }
    }
  })

  it('sends every role to a route it can access', () => {
    for (const role of ROLES) {
      expect(canAccessPath(role, homeForRole(role))).toBe(true)
    }
  })
})
