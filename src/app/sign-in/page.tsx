import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { Icon } from '@/components/icons'
import { SignInForm } from './sign-in-form'

export const metadata = { title: 'Sign in · Spandan' }

const ASSURANCES = [
  'Consent is recorded before any report is processed',
  'Unverified reports stay labelled “not reviewed by a doctor”',
  'Poor input returns “cannot assess”, never a guess',
]

export default async function SignInPage() {
  if (await getSession()) redirect('/app')

  return (
    <div className="mx-auto grid max-w-4xl overflow-hidden rounded-card border border-line bg-surface lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="hidden flex-col justify-between gap-10 bg-brand p-8 text-brand-ink lg:flex">
        <div className="grid gap-8">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.2em] text-brand-ink/70">
            Spandan workspace
          </p>
          <p className="font-display text-[2.6rem] leading-[1.05] tracking-[-0.02em]">
            Decision support.
            <br />
            <em className="text-brand-ink/80">A human decision.</em>
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-brand-ink/70">
            A calmer second read for Indian labs, clinics, and patients — built to show its limits
            as clearly as its findings.
          </p>
        </div>

        <ul className="grid gap-3">
          {ASSURANCES.map((line) => (
            <li key={line} className="flex items-start gap-2.5 text-sm text-brand-ink/80">
              <Icon name="check" className="mt-0.5 size-4 shrink-0 text-brand-ink" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </aside>

      <div className="grid gap-7 p-6 sm:p-10">
        <div className="grid gap-2">
          <p className="eyebrow">Account access</p>
          <h1 className="font-display text-4xl tracking-[-0.02em]">Sign in</h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            We use a one-time code instead of a password. Staff accounts are created by an
            organisation administrator.
          </p>
        </div>

        <SignInForm />
      </div>
    </div>
  )
}
