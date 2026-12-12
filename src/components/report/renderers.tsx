import type { ReactNode } from 'react'
import { Icon } from '@/components/icons'
import { DISCLAIMERS, verifiedBy } from '@/lib/disclaimers'
import {
  isVerified,
  type Finding,
  type Measurement,
  type ReportPayload,
  type TriageLevel,
} from '@/lib/report/payload'

/**
 * Three renderers over one contract (docs/REPORT_SPEC.md §4). They are pure
 * functions with no hooks so `renderToStaticMarkup` can test them and the PDF
 * route (T-017) can print them. Colour is never the only signal: every triage
 * level carries an icon, a text label, and a sentence.
 */

type PageProps = { payload: ReportPayload; page?: number; totalPages?: number }

export const TRIAGE_META: Record<
  TriageLevel,
  { label: string; icon: 'alert' | 'check' | 'clock'; tone: string; rule: string }
> = {
  red: {
    label: 'Emergency',
    icon: 'alert',
    tone: 'text-triage-red',
    rule: 'border-triage-red',
  },
  amber: {
    label: 'Needs a doctor',
    icon: 'alert',
    tone: 'text-triage-amber',
    rule: 'border-triage-amber',
  },
  green: {
    label: 'Nothing urgent found',
    icon: 'check',
    tone: 'text-triage-green',
    rule: 'border-triage-green',
  },
  unknown: {
    label: 'Cannot assess',
    icon: 'clock',
    tone: 'text-triage-unknown',
    rule: 'border-triage-unknown',
  },
}

/** docs/REPORT_SPEC.md §3 is the source of this sentence. */
const UNKNOWN_NEXT_STEP =
  'We could not read this report reliably. Please upload a clearer photo or show it to a doctor.'

/**
 * A cannot-assess input can never render as green. A red flag still wins: a
 * possible emergency must not be hidden behind a coverage label.
 */
function displayLevel(payload: ReportPayload): TriageLevel {
  if (payload.triage.level === 'red') return 'red'
  if (payload.meta.coverage === 'cannot_assess') return 'unknown'
  return payload.triage.level
}

function displayNextStep(payload: ReportPayload, level: TriageLevel): string {
  return level === payload.triage.level ? payload.triage.nextStep : UNKNOWN_NEXT_STEP
}

function valueText(value: number | null): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '—'
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function languageName(language: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(language) ?? language
  } catch {
    return language
  }
}

function Section({
  title,
  children,
  className = '',
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`grid gap-3 ${className}`}>
      <h2 className="eyebrow">{title}</h2>
      {children}
    </section>
  )
}

export function UnverifiedBanner({ sticky = false }: { sticky?: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 border border-line-strong bg-surface-muted px-4 py-2.5 text-sm font-semibold text-ink ${
        sticky ? 'sticky top-0 z-10 rounded-card' : 'rounded-card'
      }`}
      role="note"
    >
      <Icon name="alert" className="size-4 shrink-0 text-triage-amber" />
      {DISCLAIMERS.unverifiedLabel}
    </div>
  )
}

export function TriageBlock({ payload }: { payload: ReportPayload }) {
  const level = displayLevel(payload)
  const meta = TRIAGE_META[level]
  return (
    <section
      className={`card grid gap-2 border-l-4 p-5 ${meta.rule}`}
      aria-label={`Triage: ${meta.label}`}
    >
      <p
        className={`flex items-center gap-2 text-sm font-bold uppercase tracking-wide ${meta.tone}`}
      >
        <Icon name={meta.icon} className="size-5 shrink-0" />
        {meta.label}
      </p>
      <p className="text-base leading-relaxed text-ink">{displayNextStep(payload, level)}</p>
    </section>
  )
}

function MeasurementsTable({ measurements }: { measurements: Measurement[] }) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-line-strong text-ink-muted">
          <th className="py-2 pr-3 font-semibold">Measurement</th>
          <th className="py-2 pr-3 font-semibold">Value</th>
          <th className="py-2 font-semibold">Reference</th>
        </tr>
      </thead>
      <tbody>
        {measurements.map((measurement) => (
          <tr key={`${measurement.code}-${measurement.source}`} className="border-b border-line">
            <td className="py-2 pr-3">
              {measurement.label}
              <sup className="ml-1 text-[0.65em] text-ink-muted">{measurement.source}</sup>
            </td>
            <td className="py-2 pr-3 font-semibold tabular-nums">
              {valueText(measurement.value)}
              {measurement.unit ? ` ${measurement.unit}` : ''}
            </td>
            <td className="py-2 text-ink-muted">{measurement.refRange ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type PivotedMeasurement = {
  label: string
  unit: string
  refRange: string
  machine: string
  ai: string
  reviewer: string
}

function pivotMeasurements(measurements: Measurement[]): PivotedMeasurement[] {
  const rows = new Map<string, PivotedMeasurement>()
  for (const measurement of measurements) {
    const row = rows.get(measurement.code) ?? {
      label: measurement.label,
      unit: measurement.unit,
      refRange: measurement.refRange ?? '—',
      machine: '—',
      ai: '—',
      reviewer: '—',
    }
    row[measurement.source] = valueText(measurement.value)
    rows.set(measurement.code, row)
  }
  return [...rows.values()]
}

/** Three columns are the trust feature: machine vs AI vs reviewer. */
function SourceMeasurementsTable({ measurements }: { measurements: Measurement[] }) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-line-strong text-ink-muted">
          <th className="py-2 pr-2 font-semibold">Measurement</th>
          <th className="py-2 pr-2 font-semibold">Machine</th>
          <th className="py-2 pr-2 font-semibold">AI</th>
          <th className="py-2 pr-2 font-semibold">Reviewer</th>
          <th className="py-2 font-semibold">Reference</th>
        </tr>
      </thead>
      <tbody>
        {pivotMeasurements(measurements).map((row) => (
          <tr key={row.label} className="border-b border-line">
            <td className="py-2 pr-2">
              {row.label} {row.unit}
            </td>
            <td className="py-2 pr-2 tabular-nums">{row.machine}</td>
            <td className="py-2 pr-2 tabular-nums">{row.ai}</td>
            <td className="py-2 pr-2 tabular-nums">{row.reviewer}</td>
            <td className="py-2 text-ink-muted">{row.refRange}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function FindingsList({ findings }: { findings: Finding[] }) {
  if (findings.length === 0) {
    return <p className="text-sm text-ink-muted">No findings were returned for this input.</p>
  }
  return (
    <ul className="grid gap-2">
      {findings.map((finding) => (
        <li key={finding.code} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-ink">{finding.label}</span>
          <span className="badge">{finding.severity}</span>
          <span className="text-ink-muted">{Math.round(finding.confidence * 100)}% confidence</span>
        </li>
      ))}
    </ul>
  )
}

function MachineImpression({
  payload,
  collapsible,
}: {
  payload: ReportPayload
  collapsible: boolean
}) {
  const impression = payload.machineImpression
  if (!impression) return null
  const body = (
    <div className="grid gap-2">
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{impression.text}</p>
      <p className="text-xs text-ink-muted">
        Machine text, reproduced unchanged. OCR confidence {Math.round(impression.confidence * 100)}
        %.
      </p>
    </div>
  )
  if (!collapsible) {
    return (
      <Section title="Machine impression (verbatim)">
        <div className="card p-4">{body}</div>
      </Section>
    )
  }
  return (
    <details className="card p-4">
      <summary className="cursor-pointer text-sm font-semibold text-ink">
        What the machine said
      </summary>
      <div className="mt-3">{body}</div>
    </details>
  )
}

function ReviewBlock({ payload }: { payload: ReportPayload }) {
  if (isVerified(payload) && payload.review) {
    const review = payload.review
    return (
      <Section title="Reviewer">
        <p className="text-sm leading-relaxed text-ink">
          {verifiedBy(
            review.reviewerName ?? '',
            review.reviewerRegNo ?? '',
            new Date(review.reviewedAt ?? ''),
          )}
        </p>
        {review.notes ? <p className="text-sm text-ink-muted">{review.notes}</p> : null}
      </Section>
    )
  }
  return (
    <Section title="Reviewer">
      <p className="text-sm font-semibold text-ink">Not reviewed by a doctor</p>
      <p className="text-sm text-ink-muted">{DISCLAIMERS.unverifiedLabel}</p>
    </Section>
  )
}

export function ReportFooter({ payload, page = 1, totalPages = 1 }: PageProps) {
  return (
    <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-muted">
      <span>
        Report {payload.meta.reportId} · Page {page} of {totalPages}
      </span>
      <span>{languageName(payload.meta.language)}</span>
    </footer>
  )
}

function PatientHeader({ payload }: { payload: ReportPayload }) {
  const { patient } = payload
  return (
    <header className="grid gap-1">
      <p className="eyebrow">{payload.patient.patientRef}</p>
      <h1 className="display text-2xl leading-tight text-ink">
        {patient.displayName || 'Patient name withheld'}
      </h1>
      <p className="text-sm text-ink-muted">
        {patient.ageYears !== null ? `${patient.ageYears} years` : 'Age not recorded'} ·{' '}
        {patient.sex} · Recorded {formatDate(patient.recordedAt)}
      </p>
    </header>
  )
}

function Limitations({ payload }: { payload: ReportPayload }) {
  if (payload.limitations.length === 0) return null
  return (
    <Section title="What we could not tell">
      <ul className="grid list-disc gap-1 pl-5 text-sm leading-relaxed text-ink">
        {payload.limitations.map((limitation) => (
          <li key={limitation}>{limitation}</li>
        ))}
      </ul>
    </Section>
  )
}

/** docs/REPORT_SPEC.md §4.1: single column, triage first, note above the fold. */
export function ConsumerReport({ payload, page = 1, totalPages = 1 }: PageProps) {
  const verified = isVerified(payload)
  return (
    <article className="report-page mx-auto grid w-full max-w-2xl gap-6 text-ink">
      {verified ? null : <UnverifiedBanner sticky />}

      <p className="text-xs leading-relaxed text-ink-muted">{DISCLAIMERS.consumerTop}</p>

      <PatientHeader payload={payload} />
      <TriageBlock payload={payload} />

      {payload.meta.coverage === 'cannot_assess' ? null : (
        <Section title="What the analysis found">
          <FindingsList findings={payload.findings} />
        </Section>
      )}

      <MachineImpression payload={payload} collapsible />

      <Section title="Your numbers">
        <div className="card overflow-x-auto p-4">
          <MeasurementsTable measurements={payload.measurements} />
        </div>
      </Section>

      <Limitations payload={payload} />

      <Section title="Coverage">
        <p className="text-sm text-ink-muted">
          {payload.meta.coverage === 'cannot_assess'
            ? 'We could not assess this input reliably.'
            : `${payload.meta.coverage} coverage`}
          {payload.meta.confidence !== null
            ? ` · ${Math.round(payload.meta.confidence * 100)}% confidence`
            : ''}
        </p>
      </Section>

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
        {DISCLAIMERS.consumerFooter}
      </p>

      <ReportFooter payload={payload} page={page} totalPages={totalPages} />
    </article>
  )
}

function ClinicalSheet({
  payload,
  title,
  page = 1,
  totalPages = 1,
}: PageProps & { title: string }) {
  const verified = isVerified(payload)
  return (
    <article className="report-page mx-auto grid w-full max-w-5xl gap-6 text-ink">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div className="grid gap-1">
          <p className="eyebrow">{title}</p>
          <h1 className="display text-2xl leading-tight text-ink">
            {payload.patient.displayName || 'Patient name withheld'}
          </h1>
          <p className="text-sm text-ink-muted">
            {payload.patient.ageYears !== null
              ? `${payload.patient.ageYears} years`
              : 'Age not recorded'}{' '}
            · {payload.patient.sex} · {payload.patient.patientRef}
          </p>
        </div>
        <p className="text-sm text-ink-muted">
          {formatDate(payload.patient.recordedAt)} · {payload.technical.leads.length} leads
        </p>
      </header>

      {verified ? null : <UnverifiedBanner />}

      <div className="grid gap-6 md:grid-cols-[1.1fr_1.4fr]">
        <div className="grid gap-5">
          <TriageBlock payload={payload} />
          <MachineImpression payload={payload} collapsible={false} />
          {payload.meta.coverage === 'cannot_assess' ? (
            <p className="text-sm text-ink-muted">
              Findings are not listed because this input could not be assessed.
            </p>
          ) : (
            <Section title="AI-assisted findings">
              <FindingsList findings={payload.findings} />
            </Section>
          )}
          <ReviewBlock payload={payload} />
        </div>

        <div className="grid gap-5">
          <Section title="Measurements">
            <div className="card overflow-x-auto p-4">
              <SourceMeasurementsTable measurements={payload.measurements} />
            </div>
          </Section>
          <Limitations payload={payload} />
        </div>
      </div>

      <p className="border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
        {DISCLAIMERS.clinic}
      </p>

      <ReportFooter payload={payload} page={page} totalPages={totalPages} />
    </article>
  )
}

/** docs/REPORT_SPEC.md §4.2: screen + A4, reviewer block is explicit. */
export function ClinicReport(props: PageProps) {
  return <ClinicalSheet {...props} title="Clinic report" />
}

/**
 * docs/REPORT_SPEC.md §4.3. Lab branding, accession, and barcode are not in the
 * report contract yet; T-021 adds them. The clinical body is shared with clinic.
 */
export function LabReport(props: PageProps) {
  return <ClinicalSheet {...props} title="Laboratory report" />
}
