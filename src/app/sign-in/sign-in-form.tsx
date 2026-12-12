'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { Icon } from '@/components/icons'

type Step = 'email' | 'otp'

export function SignInForm() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    const { error } = await authClient.emailOtp.sendVerificationOtp({
      email,
      type: 'sign-in',
    })
    setPending(false)
    if (error) {
      setError('We could not send a code. Check the email address and try again.')
      return
    }
    setStep('otp')
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    const { error } = await authClient.signIn.emailOtp({ email, otp })
    setPending(false)
    if (error) {
      setError('That code is wrong or has expired. Request a new one.')
      return
    }
    router.replace('/app')
    router.refresh()
  }

  return (
    <div className="grid gap-5">
      <ol className="flex items-center gap-2 text-xs text-ink-muted">
        <li className={step === 'email' ? 'font-semibold text-brand' : ''}>1 · Email</li>
        <li aria-hidden="true" className="h-px w-5 bg-line-strong" />
        <li className={step === 'otp' ? 'font-semibold text-brand' : ''}>2 · Code</li>
      </ol>

      {step === 'email' ? (
        <form onSubmit={requestOtp} className="grid gap-4" noValidate>
          <div className="grid gap-1.5">
            <label htmlFor="email" className="text-sm font-medium">
              Work or personal email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
              placeholder="you@example.com"
            />
          </div>
          <button type="submit" disabled={pending} className="btn btn-primary w-full">
            {pending ? 'Sending…' : 'Email me a code'}
            {pending ? null : <Icon name="arrow-right" className="size-4" />}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="grid gap-4" noValidate>
          <p className="text-sm leading-relaxed text-ink-muted">
            We sent a 6-digit code to <span className="font-medium text-ink">{email}</span>. It
            expires in 5 minutes.
          </p>
          <div className="grid gap-1.5">
            <label htmlFor="otp" className="text-sm font-medium">
              Sign-in code
            </label>
            <input
              id="otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
              className="field max-w-56 text-center text-lg font-semibold tracking-[0.4em] tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={pending || otp.length !== 6}
              className="btn btn-primary"
            >
              {pending ? 'Checking…' : 'Sign in'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('email')
                setOtp('')
                setError(null)
              }}
              className="btn btn-quiet w-fit"
            >
              Use a different email
            </button>
          </div>
        </form>
      )}

      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-field border border-triage-red/30 bg-triage-red/5 p-3 text-sm text-triage-red"
        >
          <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
        Only synthetic development accounts exist today. Do not enter real patient information.
      </p>
    </div>
  )
}
