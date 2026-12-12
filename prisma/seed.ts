import { createHash, randomUUID } from 'node:crypto'
import { prisma } from '../src/lib/db'
import { withOrg } from '../src/lib/scope'
import type { Role } from '../src/lib/roles'
import { syntheticReportPayload } from '../src/test/fixtures/report-payload'

// Synthetic seed only (docs/AGENTS.md §6). Names, references, and emails are
// invented; the `.test` domain is reserved and cannot receive mail.
const LAB_ORG_ID = '11111111-1111-4111-8111-111111111111'
const CLINIC_ORG_ID = '22222222-2222-4222-8222-222222222222'
const CONSUMER_ORG_ID = '33333333-3333-4333-8333-333333333333'
const INTERNAL_ORG_ID = '44444444-4444-4444-8444-444444444444'
const CONSUMER_USER_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'

// Dev-only API key for the seeded lab. The plaintext is printed by the seed and
// only its hash is stored; never reuse a fixed key outside development.
const LAB_API_KEY_PREFIX = '5eed5eed1ab0'
const LAB_API_KEY = `spd_${LAB_API_KEY_PREFIX}_${'5eed'.repeat(12)}`

const ORGS = [
  {
    id: LAB_ORG_ID,
    name: 'Synthetic Diagnostics Lab',
    type: 'LAB' as const,
  },
  {
    id: CLINIC_ORG_ID,
    name: 'Synthetic Clinic',
    type: 'CLINIC' as const,
  },
  {
    id: CONSUMER_ORG_ID,
    name: 'Synthetic Consumer Space',
    type: 'CONSUMER' as const,
  },
  {
    id: INTERNAL_ORG_ID,
    name: 'Synthetic Operations',
    type: 'INTERNAL' as const,
  },
]

const USERS: {
  id: string
  email: string
  name: string
  orgId: string
  role: Role
  registrationNumber?: string
}[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'doctor@example.test',
    name: 'Synthetic Clinic Doctor',
    orgId: CLINIC_ORG_ID,
    role: 'CLINIC_DOCTOR',
  },
  {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'operator@example.test',
    name: 'Synthetic Lab Operator',
    orgId: LAB_ORG_ID,
    role: 'LAB_OPERATOR',
  },
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    email: 'labadmin@example.test',
    name: 'Synthetic Lab Admin',
    orgId: LAB_ORG_ID,
    role: 'LAB_ADMIN',
  },
  {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    email: 'cardiologist@example.test',
    name: 'Synthetic Cardiologist',
    orgId: CLINIC_ORG_ID,
    role: 'CARDIOLOGIST',
    // Clearly synthetic, never modelled on a real practitioner (safety rule 5).
    registrationNumber: 'SYNTHETIC-REG-0000',
  },
  {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    email: 'patient@example.test',
    name: 'Synthetic Patient',
    orgId: CONSUMER_ORG_ID,
    role: 'CONSUMER',
  },
  {
    id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    email: 'admin@example.test',
    name: 'Synthetic Administrator',
    orgId: INTERNAL_ORG_ID,
    role: 'ADMIN',
  },
]

async function main() {
  // Also remove users auto-created by a dev sign-in with a seeded email, or the
  // fixed-ID insert below collides on the unique email.
  await prisma.user.deleteMany({
    where: {
      OR: [{ id: { in: USERS.map((u) => u.id) } }, { email: { in: USERS.map((u) => u.email) } }],
    },
  })
  await prisma.organisation.deleteMany({
    where: { type: 'CONSUMER', memberships: { none: {} } },
  })
  for (const org of ORGS) await prisma.organisation.deleteMany({ where: { id: org.id } })

  // Users first: the consumer's consent row references this user.
  for (const user of USERS) {
    await prisma.user.create({
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: true,
        registrationNumber: user.registrationNumber ?? null,
      },
    })
  }

  for (const [index, org] of ORGS.entries()) {
    await prisma.organisation.create({ data: org })

    await withOrg(org.id, async (tx) => {
      const patient = await tx.patient.create({
        data: {
          orgId: org.id,
          fullName: `Synthetic Patient ${index + 1}`,
          ageYears: 40 + index,
          sex: index === 0 ? 'FEMALE' : 'MALE',
          externalRef: `SEED-${index + 1}`,
        },
      })

      const consent = await tx.consent.create({
        data: {
          orgId: org.id,
          patientId: patient.id,
          subjectUserId: org.type === 'CONSUMER' ? CONSUMER_USER_ID : null,
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'seed', fixture: randomUUID() },
        },
      })

      const study = await tx.ecgStudy.create({
        data: {
          orgId: org.id,
          patientId: patient.id,
          consentId: consent.id,
          inputType: 'WFDB',
          status: 'UPLOADED',
        },
        select: { id: true },
      })

      // One clinic case waiting for the seeded cardiologist (T-020). The run has
      // no report yet: the first claim creates it, exactly like the real flow.
      if (org.type === 'CLINIC') {
        await tx.ecgStudy.update({
          where: { id: study.id },
          data: {
            status: 'ANALYSED',
            quality: { verdict: 'ok', reasons: [] },
            qualityCheckedAt: new Date(),
          },
        })
        const base = syntheticReportPayload()
        await tx.analysisRun.create({
          data: {
            orgId: org.id,
            studyId: study.id,
            modelVersion: 'stub-0.1',
            output: {
              ...base,
              meta: { ...base.meta, kind: 'clinic', status: 'ai_only' },
              patient: {
                ...base.patient,
                displayName: patient.fullName,
                ageYears: patient.ageYears,
                sex: patient.sex === 'FEMALE' ? 'female' : 'male',
                patientRef: patient.externalRef ?? 'SEED',
              },
            },
          },
        })
      }
    })
  }

  for (const user of USERS) {
    await prisma.membership.create({
      data: { userId: user.id, orgId: user.orgId, role: user.role },
    })
  }

  await prisma.apiKey.upsert({
    where: { prefix: LAB_API_KEY_PREFIX },
    create: {
      orgId: LAB_ORG_ID,
      name: 'Synthetic lab integration',
      prefix: LAB_API_KEY_PREFIX,
      hash: createHash('sha256').update(LAB_API_KEY).digest('hex'),
      scopes: ['studies:write', 'studies:read'],
    },
    update: {
      hash: createHash('sha256').update(LAB_API_KEY).digest('hex'),
      revokedAt: null,
    },
  })

  console.info(`Seeded ${ORGS.length} organisations, ${USERS.length} users, synthetic data only.`)
  console.info(`Dev lab API key: ${LAB_API_KEY}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
