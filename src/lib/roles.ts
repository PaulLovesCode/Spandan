/**
 * Roles mirror the Prisma `Role` enum. Kept as a plain union so policy logic
 * can be unit-tested without a database or generated client.
 */
export const ROLES = [
  'CONSUMER',
  'CLINIC_DOCTOR',
  'LAB_OPERATOR',
  'LAB_ADMIN',
  'CARDIOLOGIST',
  'ADMIN',
] as const

export type Role = (typeof ROLES)[number]

export const ROLE_LABEL: Record<Role, string> = {
  CONSUMER: 'Patient',
  CLINIC_DOCTOR: 'Clinic doctor',
  LAB_OPERATOR: 'Lab operator',
  LAB_ADMIN: 'Lab admin',
  CARDIOLOGIST: 'Cardiologist',
  ADMIN: 'Administrator',
}
