import Link from 'next/link'
import { notFound } from 'next/navigation'
import { DataRights } from '@/components/data-rights'
import { Icon } from '@/components/icons'
import { PatientTimeline } from '@/components/patients/timeline'
import { deletionRequestsFor } from '@/lib/deletion'
import { requireRoute } from '@/lib/guards'
import { patientTimeline } from '@/lib/patients'

export const metadata = { title: 'Patient timeline · Spandan' }

const SEX_LABEL: Record<string, string> = {
  FEMALE: 'female',
  MALE: 'male',
  OTHER: 'other',
  UNKNOWN: 'sex not recorded',
}

export default async function PatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ notice?: string; error?: string }>
}) {
  const ctx = await requireRoute('/clinic')
  const { id } = await params
  const query = await searchParams
  const timeline = await patientTimeline(ctx.orgId, id)
  if (!timeline) notFound()

  const { patient, studies } = timeline
  const requests = await deletionRequestsFor(ctx.orgId, id)
  const age = patient.ageYears === null ? 'Age not recorded' : `${patient.ageYears} years`

  return (
    <div className="mx-auto grid max-w-4xl gap-8">
      <Link href="/clinic" className="link inline-flex w-fit items-center gap-1 text-sm">
        <span aria-hidden="true">←</span> Patients
      </Link>

      <div className="grid gap-4">
        <div className="grid gap-2">
          <p className="eyebrow">Patient</p>
          <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">{patient.fullName}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
            {patient.externalRef ? (
              <span>
                Ref <span className="font-mono">{patient.externalRef}</span>
              </span>
            ) : null}
            <span>{age}</span>
            <span>{SEX_LABEL[patient.sex] ?? 'sex not recorded'}</span>
          </p>
        </div>

        <p className="flex items-start gap-2 rounded-card border border-line bg-surface-muted px-5 py-4 text-xs leading-relaxed text-ink-muted">
          <Icon name="shield" className="mt-0.5 size-4 shrink-0 text-brand" />
          AI-assisted analysis only. A study is verified only when a registered practitioner records
          a review decision below. A poor-quality recording must be retaken, not guessed.
        </p>
      </div>

      <PatientTimeline patient={patient} studies={studies} />

      <DataRights
        patientId={patient.id}
        returnTo={`/clinic/patients/${patient.id}`}
        requests={requests}
        hasReports={studies.some((study) => study.run?.report)}
        audience="clinic"
        notice={query.notice}
        error={query.error}
      />
    </div>
  )
}
