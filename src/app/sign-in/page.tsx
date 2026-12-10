import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { SignInForm } from './sign-in-form'

export const metadata = { title: 'Sign in · Spandan' }

export default async function SignInPage() {
  if (await getSession()) redirect('/app')

  return (
    <div className="mx-auto grid max-w-md gap-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-ink-muted">
          We use a one-time code instead of a password. Staff accounts are created by an
          organisation administrator.
        </p>
      </div>
      <SignInForm />
    </div>
  )
}
