import { randomUUID } from 'node:crypto'
import { prisma } from '../src/lib/db'
import { withOrg } from '../src/lib/scope'

// Synthetic seed only (docs/AGENTS.md §6). Names, references, and dates are
// invented; no real patient data, phone numbers, or identifiers.
const ORGS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Synthetic Diagnostics Lab',
    type: 'LAB' as const,
  },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Synthetic Clinic', type: 'CLINIC' as const },
]

async function main() {
  for (const org of ORGS) await prisma.organisation.deleteMany({ where: { id: org.id } })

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
          purpose: 'ANALYSIS',
          version: 'v1.0',
          evidence: { source: 'seed', fixture: randomUUID() },
        },
      })

      await tx.ecgStudy.create({
        data: {
          orgId: org.id,
          patientId: patient.id,
          consentId: consent.id,
          inputType: 'WFDB',
          status: 'UPLOADED',
        },
      })
    })
  }

  console.info(`Seeded ${ORGS.length} organisations with synthetic patients and studies.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
