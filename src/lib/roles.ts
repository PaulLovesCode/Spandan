export const ROLES = [
  'CONSUMER',
  'CLINIC_DOCTOR',
  'LAB_OPERATOR',
  'LAB_ADMIN',
  'CARDIOLOGIST',
  'ADMIN',
] as const

export type Role = (typeof ROLES)[number]

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value)
}

export const ROLE_LABEL: Record<Role, string> = {
  CONSUMER: 'Patient',
  CLINIC_DOCTOR: 'Clinic doctor',
  LAB_OPERATOR: 'Lab operator',
  LAB_ADMIN: 'Lab admin',
  CARDIOLOGIST: 'Cardiologist',
  ADMIN: 'Administrator',
}
