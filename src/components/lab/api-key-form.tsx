'use client'

import { useActionState } from 'react'
import { createKey, type KeyState } from '@/lib/lab-actions'

const INITIAL: KeyState = { error: null, plaintext: null, name: null }

export function ApiKeyForm() {
  const [state, action, pending] = useActionState(createKey, INITIAL)

  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <div className="grid gap-1">
            <label htmlFor="key-name" className="text-sm font-medium">
              Key name
            </label>
            <input
              id="key-name"
              name="name"
              required
              minLength={2}
              maxLength={60}
              placeholder="LIS integration"
              className="field max-w-xs"
            />
          </div>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-sm font-medium">Scopes</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="scopes" value="studies:write" defaultChecked />
                Submit studies
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="scopes" value="studies:read" defaultChecked />
                Read status
              </label>
            </div>
          </fieldset>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? 'Creating…' : 'Create key'}
          </button>
        </div>
      </form>

      {state.error ? (
        <p role="alert" className="text-sm font-medium text-triage-red">
          {state.error}
        </p>
      ) : null}

      {state.plaintext ? (
        <div className="grid gap-2 rounded-card border border-triage-amber/40 bg-surface p-4">
          <p className="text-sm font-semibold">Copy the key for “{state.name}” now</p>
          <code className="select-all break-all rounded-field bg-surface-muted px-3 py-2 font-mono text-xs">
            {state.plaintext}
          </code>
          <p className="text-xs leading-relaxed text-ink-muted">
            This is the only time the key is shown. Store it in the lab system. If it leaks, revoke
            it and create a new one; revocation takes effect on the next request.
          </p>
        </div>
      ) : null}
    </div>
  )
}
