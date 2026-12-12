import type { Role } from './roles'

/**
 * Route-level access. Separate from the action matrix: a consumer may read
 * their own study (`study:read`) but must never reach the clinic workspace.
 */
export const PROTECTED_ROUTES = {
  '/clinic': ['CLINIC_DOCTOR', 'LAB_ADMIN', 'ADMIN'],
  '/lab': ['LAB_OPERATOR', 'LAB_ADMIN', 'ADMIN'],
  '/lab/developer': ['LAB_ADMIN', 'ADMIN'],
  '/review': ['CARDIOLOGIST', 'ADMIN'],
  '/consumer': ['CONSUMER', 'ADMIN'],
  '/admin': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>

export type RoutePath = keyof typeof PROTECTED_ROUTES

export function canAccessPath(role: Role, path: RoutePath): boolean {
  return (PROTECTED_ROUTES[path] as readonly Role[]).includes(role)
}

export function homeForRole(role: Role): RoutePath {
  switch (role) {
    case 'CONSUMER':
      return '/consumer'
    case 'CARDIOLOGIST':
      return '/review'
    case 'LAB_OPERATOR':
    case 'LAB_ADMIN':
      return '/lab'
    case 'CLINIC_DOCTOR':
      return '/clinic'
    case 'ADMIN':
      return '/admin'
  }
}
