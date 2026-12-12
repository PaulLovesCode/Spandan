import Link from 'next/link'
import { Icon } from '@/components/icons'
import { requireRoute } from '@/lib/guards'
import { createPatient } from '@/lib/patient-actions'
import { listPatients, PATIENTS_PAGE_SIZE } from '@/lib/patients'
import { studyStatusFor } from '@/lib/study-status'

export const metadata = { title: 'Patients · Spandan' }

const ERROR_COPY: Record<string, string> = {
  invalid: 'Check the name and age. The name is required (2–120 characters) and age must be 0–130.',
}

const SEX_LABEL: Record<string, string> = {
  FEMALE: 'female',
  MALE: 'male',
  OTHER: 'other',
  UNKNOWN: 'not recorded',
}

const INPUT_SHORT: Record<string, string> = {
  PDF: 'PDF',
  IMAGE: 'Photo',
  WFDB: 'Signal',
  CSV: 'CSV',
  XML_SCP: 'SCP',
  DICOM: 'DICOM',
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export default async function ClinicPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; error?: string }>
}) {
  const ctx = await requireRoute('/clinic')
  const params = await searchParams
  const q = typeof params.q === 'string' ? params.q : ''
  const requestedPage = Number.parseInt(params.page ?? '1', 10)
  const result = await listPatients(ctx.orgId, {
    q,
    page: Number.isFinite(requestedPage) ? requestedPage : 1,
  })
  const error = typeof params.error === 'string' ? ERROR_COPY[params.error] : undefined
  const first = result.total === 0 ? 0 : (result.page - 1) * PATIENTS_PAGE_SIZE + 1
  const last = Math.min(result.page * PATIENTS_PAGE_SIZE, result.total)
  const pageHref = (page: number) => {
    const query = new URLSearchParams()
    if (q) query.set('q', q)
    query.set('page', String(page))
    return `/clinic?${query.toString()}`
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <div className="grid gap-2">
        <p className="eyebrow">Clinic workspace</p>
        <h1 className="display text-4xl tracking-[-0.02em] sm:text-5xl">Patients</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          Register a patient, then upload their ECG. A study is only processed when an active
          analysis consent exists for that patient. AI-assisted analysis never replaces a doctor.
        </p>
      </div>

      <section className="card grid gap-4 p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-field bg-brand-soft text-brand">
            <Icon name="file" className="size-4" />
          </span>
          <div className="grid gap-1">
            <h2 className="font-semibold">Register a patient</h2>
            <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
              Use the clinic&apos;s own reference so the record matches your register. Phone is not
              collected here.
            </p>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-field border border-triage-red/30 bg-triage-red/5 px-4 py-3 text-sm text-triage-red"
          >
            {error}
          </p>
        ) : null}

        <form action={createPatient} className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1 sm:col-span-2">
            <label htmlFor="fullName" className="text-sm font-medium">
              Full name
            </label>
            <input
              id="fullName"
              name="fullName"
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
              className="field"
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor="externalRef" className="text-sm font-medium">
              Clinic reference <span className="text-ink-muted">(optional)</span>
            </label>
            <input id="externalRef" name="externalRef" maxLength={60} className="field" />
          </div>

          <div className="grid gap-1">
            <label htmlFor="ageYears" className="text-sm font-medium">
              Age in years <span className="text-ink-muted">(optional)</span>
            </label>
            <input
              id="ageYears"
              name="ageYears"
              type="number"
              inputMode="numeric"
              min={0}
              max={130}
              className="field"
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor="sex" className="text-sm font-medium">
              Sex
            </label>
            <select id="sex" name="sex" defaultValue="UNKNOWN" className="field">
              <option value="UNKNOWN">Not recorded</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="flex items-end">
            <button type="submit" className="btn btn-primary">
              Add patient
              <Icon name="arrow-right" className="size-4" />
            </button>
          </div>
        </form>
      </section>

      <section className="card overflow-hidden">
        <div className="grid gap-3 border-b border-line px-6 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Patient list</h2>
            <span className="text-xs text-ink-muted" aria-live="polite">
              {result.total === 0
                ? 'No patients'
                : `${first}–${last} of ${result.total}${q ? ' matching' : ''}`}
            </span>
          </div>
          <form role="search" className="flex flex-wrap items-center gap-2">
            <label htmlFor="q" className="sr-only">
              Search patients by name or clinic reference
            </label>
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={80}
              placeholder="Search name or reference"
              className="field max-w-xs"
            />
            <button type="submit" className="btn btn-secondary">
              Search
            </button>
            {q ? (
              <Link href="/clinic" className="btn btn-quiet">
                Clear
              </Link>
            ) : null}
          </form>
        </div>

        {result.patients.length === 0 ? (
          <div className="grid justify-items-start gap-3 px-6 py-10">
            <span className="grid size-10 place-items-center rounded-field bg-surface-muted text-ink-muted">
              <Icon name="file" className="size-5" />
            </span>
            <div className="grid gap-1">
              <h3 className="font-semibold">{q ? 'No matching patient' : 'No patients yet'}</h3>
              <p className="max-w-md text-sm text-ink-muted">
                {q
                  ? 'Search matches the full name or the clinic reference. Try a shorter term.'
                  : 'Register the first patient above. Their timeline starts once an ECG is uploaded.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Patients in this clinic, newest first, with their most recent ECG study
              </caption>
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th scope="col" className="px-6 py-3 font-semibold">
                    Patient
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Reference
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Age
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Last study
                  </th>
                  <th scope="col" className="px-6 py-3 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.patients.map((patient) => {
                  const status = patient.lastStudy ? studyStatusFor(patient.lastStudy) : null
                  return (
                    <tr key={patient.id}>
                      <td className="px-6 py-3">
                        <Link href={`/clinic/patients/${patient.id}`} className="link">
                          {patient.fullName}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-ink-muted">
                        {patient.externalRef ?? '—'}
                      </td>
                      <td className="px-3 py-3 text-ink-muted">
                        {patient.ageYears === null
                          ? 'Not recorded'
                          : `${patient.ageYears} · ${SEX_LABEL[patient.sex] ?? 'not recorded'}`}
                      </td>
                      <td className="px-3 py-3 text-ink-muted">
                        {patient.lastStudy
                          ? `${INPUT_SHORT[patient.lastStudy.inputType] ?? 'ECG'} · ${formatDate(patient.lastStudy.createdAt)}`
                          : 'No ECG'}
                      </td>
                      <td className="px-6 py-3">
                        {status ? (
                          <span className={`badge ${status.badge}`}>{status.label}</span>
                        ) : (
                          <span className="badge badge-neutral">No study</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {result.pageCount > 1 ? (
          <nav
            aria-label="Patient pages"
            className="flex items-center justify-between gap-3 border-t border-line px-6 py-3 text-sm"
          >
            {result.page > 1 ? (
              <Link href={pageHref(result.page - 1)} className="btn btn-secondary">
                Previous
              </Link>
            ) : (
              <span className="btn btn-secondary pointer-events-none opacity-50" aria-hidden="true">
                Previous
              </span>
            )}
            <span className="text-xs text-ink-muted">
              Page {result.page} of {result.pageCount}
            </span>
            {result.page < result.pageCount ? (
              <Link href={pageHref(result.page + 1)} className="btn btn-secondary">
                Next
              </Link>
            ) : (
              <span className="btn btn-secondary pointer-events-none opacity-50" aria-hidden="true">
                Next
              </span>
            )}
          </nav>
        ) : null}
      </section>
    </div>
  )
}
