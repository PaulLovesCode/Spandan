import Link from 'next/link'
import { Icon } from '@/components/icons'

const STEPS = [
  {
    number: '01',
    title: 'Upload a report',
    body: 'A lab sends a PDF. A patient sends a clear photo of a printed ECG report. No app, no extra hardware.',
  },
  {
    number: '02',
    title: 'Check the input first',
    body: 'Blur, glare, skew, cropping, and resolution are measured before anything is read. Poor input is refused, not guessed at.',
  },
  {
    number: '03',
    title: 'Analyse, then review',
    body: 'The machine reading is shown as AI-assisted analysis. A cardiologist records a decision before any report is called verified.',
  },
]

const LIMITS = [
  {
    title: 'No diagnosis',
    body: 'Spandan describes what it read and what needs attention. It never tells you what disease you have.',
  },
  {
    title: 'No guess from poor input',
    body: 'If a photo is too blurred or cropped, the result is “cannot assess”. A low-confidence number is not invented.',
  },
  {
    title: 'No invented authority',
    body: 'No accuracy figure, certification, doctor name, or hospital is shown until a real one exists and is recorded.',
  },
  {
    title: 'No verified report without a doctor',
    body: 'Every unverified page says “AI-generated, not reviewed by a doctor”. Verification needs a recorded decision.',
  },
]

export default function HomePage() {
  return (
    <div className="grid gap-20 sm:gap-28">
      <section className="grid gap-12 lg:grid-cols-[1.12fr_0.88fr] lg:items-center">
        <div className="grid gap-7">
          <p className="eyebrow flex items-center gap-3">
            <span aria-hidden="true" className="h-px w-8 bg-brand" />
            ECG decision support · India
          </p>

          <h1 className="display text-[2.65rem] leading-[1.02] tracking-[-0.025em] sm:text-6xl lg:text-[4.1rem]">
            A second read of every ECG, <em className="text-brand">with a doctor in the loop.</em>
          </h1>

          <p className="max-w-xl text-lg leading-relaxed text-ink-muted">
            Spandan reads ECG reports for labs, clinics, and patients in India. It highlights what
            may need attention, states plainly what it could not assess, and never replaces a
            clinician’s review.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/sign-in" className="btn btn-primary">
              Sign in to your workspace
              <Icon name="arrow-right" className="size-4" />
            </Link>
            <a href="#how-it-works" className="btn btn-secondary">
              See how it works
            </a>
          </div>

          <p className="max-w-lg text-xs leading-relaxed text-ink-muted">
            Early build, not a live medical service. Public datasets are non-Indian; this limitation
            is stated wherever results are discussed. No clinical accuracy claim is made.
          </p>
        </div>

        <aside className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-3 hidden rounded-[1.4rem] border border-line bg-surface-muted/70 sm:block"
          />
          <div className="card relative grid gap-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow">Report specimen</span>
              <span className="badge badge-warn">Not reviewed</span>
            </div>

            <div className="rounded-field border border-line bg-surface-muted p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-triage-unknown">
                Cannot assess
              </p>
              <p className="mt-2 font-display text-2xl leading-snug tracking-[-0.01em]">
                This photo was too blurred to read reliably.
              </p>
              <p className="mt-2 text-sm text-ink-muted">
                Upload a clearer photo, or show the original report to a doctor.
              </p>
            </div>

            <ul className="grid gap-2.5 text-sm">
              {[
                'Measurements appear only when the machine can read them',
                'Missing values show a dash, never a zero',
                'What could not be told is listed, not hidden',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Icon name="check" className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span className="text-ink-muted">{line}</span>
                </li>
              ))}
            </ul>

            <p className="border-t border-line pt-4 text-xs text-ink-muted">
              Illustration only, not patient data. Every unverified report carries:{' '}
              <span className="font-medium text-ink">AI-generated, not reviewed by a doctor.</span>
            </p>
          </div>
        </aside>
      </section>

      <section id="how-it-works" className="grid scroll-mt-24 gap-8">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="grid gap-2">
            <p className="eyebrow">The pipeline</p>
            <h2 className="display text-3xl tracking-[-0.02em] sm:text-4xl">
              Three checks before anything is shown.
            </h2>
          </div>
          <p className="max-w-sm text-sm text-ink-muted sm:text-right">
            Quality beats speed. A refused photo is safer than a confident guess from an unreadable
            one.
          </p>
        </div>

        <ol className="divide-y divide-line border-y border-line">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="grid gap-3 py-7 sm:grid-cols-[4rem_1fr_1.3fr] sm:items-baseline sm:gap-6"
            >
              <span className="font-display text-2xl tabular-nums text-brand/70">
                {step.number}
              </span>
              <h3 className="font-display text-2xl tracking-[-0.01em]">{step.title}</h3>
              <p className="max-w-xl text-sm leading-relaxed text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-8">
        <div className="grid gap-2">
          <p className="eyebrow">Boundaries, by design</p>
          <h2 className="display max-w-2xl text-3xl tracking-[-0.02em] sm:text-4xl">
            What Spandan will not do.
          </h2>
        </div>

        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {LIMITS.map((limit) => (
            <article key={limit.title} className="grid gap-1.5 border-t border-line pt-4">
              <h3 className="font-semibold">{limit.title}</h3>
              <p className="max-w-md text-sm leading-relaxed text-ink-muted">{limit.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-5 border-l-2 border-triage-red bg-surface px-6 py-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="grid gap-1.5">
          <h2 className="font-display text-2xl tracking-[-0.01em]">If this is an emergency</h2>
          <p className="max-w-2xl text-sm text-ink-muted">
            Chest pain, breathlessness, fainting, or a very fast or slow heartbeat needs medical
            help now. Call 108 or go to the nearest emergency department. Do not wait for this app.
          </p>
        </div>
        <p className="text-sm font-semibold tabular-nums text-triage-red">108</p>
      </section>

      <section className="grid gap-6 border-t border-line pt-10 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="grid gap-2">
          <h2 className="display text-3xl tracking-[-0.02em]">Start with one report.</h2>
          <p className="max-w-xl text-sm text-ink-muted">
            Patients can upload a photo. Labs and clinics get a workspace with consent, audit, and
            review built in.
          </p>
        </div>
        <Link href="/sign-in" className="btn btn-primary w-fit">
          Sign in
          <Icon name="arrow-right" className="size-4" />
        </Link>
      </section>
    </div>
  )
}
