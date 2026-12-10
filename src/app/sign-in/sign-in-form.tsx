'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'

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
    <div className="grid gap-4 rounded-card border border-line bg-surface p-6">
      {step === 'email' ? (
        <form onSubmit={requestOtp} className="grid gap-4" noValidate>
          <div className="grid gap-1">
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
              className="rounded border border-line px-3 py-2"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="rounded bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {pending ? 'Sending…' : 'Email me a code'}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="grid gap-4" noValidate>
          <p className="text-sm text-ink-muted">
            We sent a 6-digit code to <span className="font-medium text-ink">{email}</span>. It
            expires in 5 minutes.
          </p>
          <div className="grid gap-1">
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
              className="rounded border border-line px-3 py-2 tracking-widest"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={pending || otp.length !== 6}
              className="rounded bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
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
              className="rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
            >
              Use a different email
            </button>
          </div>
        </form>
      )}

      {error ? (
        <p role="alert" className="text-sm text-triage-red">
          {error}
        </p>
      ) : null}
    </div>
  )
}
