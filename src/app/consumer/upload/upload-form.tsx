'use client'

import { useState, type ChangeEvent } from 'react'
import Link from 'next/link'
import { Icon } from '@/components/icons'

const MAX_BYTES = 20 * 1024 * 1024
const MESSAGES: Record<string, string> = {
  file_required: 'Choose a PDF or a photo of the ECG report.',
  file_too_large: 'That file is too large. The limit is 20 MB.',
  unsupported_format: 'That file is not a PDF, JPEG, PNG, WebP, or TIFF.',
  consent_missing: 'Give analysis consent before uploading a report.',
  workspace_incomplete: 'Upload failed. Try again, or sign out and in again.',
  unauthorised: 'Sign in to upload a report.',
}

type State =
  | { phase: 'idle' }
  | { phase: 'uploading'; progress: number }
  | { phase: 'done'; studyId: string }
  | { phase: 'error'; message: string }

function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function locallyInvalid(file: File | null): boolean {
  if (!file) return false
  if (file.size > MAX_BYTES) return true
  return Boolean(file.type && file.type !== 'application/pdf' && !file.type.startsWith('image/'))
}

export function UploadForm() {
  const [file, setFile] = useState<File | null>(null)
  const [state, setState] = useState<State>({ phase: 'idle' })

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null
    setFile(chosen)
    setState({ phase: 'idle' })
    if (chosen && chosen.size > MAX_BYTES) {
      setState({ phase: 'error', message: MESSAGES.file_too_large ?? 'Upload failed.' })
      return
    }
    if (
      chosen &&
      chosen.type &&
      chosen.type !== 'application/pdf' &&
      !chosen.type.startsWith('image/')
    ) {
      setState({ phase: 'error', message: MESSAGES.unsupported_format ?? 'Upload failed.' })
    }
  }

  function start() {
    if (!file) {
      setState({ phase: 'error', message: MESSAGES.file_required ?? 'Upload failed.' })
      return
    }
    setState({ phase: 'uploading', progress: 0 })

    const body = new FormData()
    body.append('file', file)
    const request = new XMLHttpRequest()
    request.open('POST', '/api/studies')
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setState({ phase: 'uploading', progress: Math.round((event.loaded / event.total) * 100) })
      }
    }
    request.onload = () => {
      const payload = safeJson(request.responseText)
      if (request.status === 201 && typeof payload?.studyId === 'string') {
        setState({ phase: 'done', studyId: payload.studyId })
        return
      }
      const code = typeof payload?.error?.code === 'string' ? payload.error.code : ''
      setState({
        phase: 'error',
        message: MESSAGES[code] ?? 'Upload failed. Check the file and try again.',
      })
    }
    request.onerror = () => {
      setState({ phase: 'error', message: 'Connection lost. Your file was not saved. Try again.' })
    }
    request.send(body)
  }

  if (state.phase === 'done') {
    return (
      <div className="card grid gap-5 p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
            <Icon name="check" className="size-5" />
          </span>
          <div className="grid gap-1">
            <h2 role="status" className="font-display text-2xl tracking-[-0.01em]">
              Report received
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Your file is stored securely. The quality check runs next. Automated analysis is not
              enabled yet, so no result has been produced.
            </p>
          </div>
        </div>

        <ol className="grid gap-0 border-y border-line py-1">
          <li className="flex items-center gap-3 py-2.5">
            <span className="grid size-6 place-items-center rounded-full bg-brand text-brand-ink">
              <Icon name="check" className="size-3.5" />
            </span>
            <span className="text-sm font-medium">Uploaded and validated</span>
          </li>
          <li className="flex items-center gap-3 border-t border-line py-2.5">
            <span className="grid size-6 place-items-center rounded-full border border-brand/30 text-brand">
              <Icon name="clock" className="size-3.5" />
            </span>
            <span className="text-sm">Quality check queued</span>
          </li>
          <li className="flex items-center gap-3 border-t border-line py-2.5">
            <span className="grid size-6 place-items-center rounded-full border border-line text-ink-faint">
              <Icon name="file" className="size-3.5" />
            </span>
            <span className="text-sm text-ink-muted">Analysis not enabled yet</span>
          </li>
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            Reference <span className="break-all font-mono text-ink">{state.studyId}</span>
          </p>
          <Link href="/consumer" className="btn btn-secondary">
            Back to your reports
            <Icon name="arrow-right" className="size-4" />
          </Link>
        </div>
      </div>
    )
  }

  const uploading = state.phase === 'uploading'

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <input
          id="ecg-file"
          name="file"
          type="file"
          accept="application/pdf,image/*"
          onChange={choose}
          disabled={uploading}
          aria-describedby="ecg-file-help"
          className="peer sr-only"
        />
        <label
          htmlFor="ecg-file"
          className="group grid cursor-pointer justify-items-center gap-3 rounded-card border border-dashed border-line-strong bg-surface px-6 py-10 text-center transition-colors hover:border-brand hover:bg-brand-soft/40 peer-focus-visible:ring-2 peer-focus-visible:ring-focus peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper"
        >
          <span className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand transition-colors group-hover:bg-surface">
            <Icon name="camera" className="size-6" />
          </span>
          <span className="grid gap-1">
            <span className="font-semibold">
              {file ? 'Choose a different file' : 'Take a photo or choose a file'}
            </span>
            <span className="text-sm text-ink-muted">
              PDF, JPEG, PNG, WebP, or TIFF · up to 20 MB
            </span>
          </span>
        </label>

        {file ? (
          <div className="flex items-center gap-2.5 rounded-field border border-line bg-surface-muted px-3.5 py-2.5">
            <Icon name="file" className="size-4 shrink-0 text-ink-muted" />
            <span className="truncate text-sm font-medium">{file.name}</span>
            <span className="ml-auto shrink-0 text-xs tabular-nums text-ink-muted">
              {fileSize(file.size)}
            </span>
          </div>
        ) : null}

        <p id="ecg-file-help" className="text-xs leading-relaxed text-ink-muted">
          Photos are re-encoded to remove location and camera metadata. Nothing outside the scan is
          used.
        </p>
      </div>

      {uploading ? (
        <div className="grid gap-2">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.progress}
            aria-label="Upload progress"
            className="h-2 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-150"
              style={{ width: `${state.progress}%` }}
            />
          </div>
          <p className="text-xs tabular-nums text-ink-muted">
            Uploading and validating… {state.progress}%
          </p>
        </div>
      ) : null}

      {state.phase === 'error' ? (
        <div className="grid justify-items-start gap-3 rounded-field border border-triage-red/30 bg-triage-red/5 p-4">
          <p role="alert" className="flex items-start gap-2 text-sm text-triage-red">
            <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
            {state.message}
          </p>
          {locallyInvalid(file) ? null : (
            <button type="button" onClick={start} className="btn btn-secondary">
              Try again
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={uploading || !file}
          className="btn btn-primary w-full sm:w-fit"
        >
          {uploading ? 'Uploading…' : 'Upload report'}
          {uploading ? null : <Icon name="arrow-right" className="size-4" />}
        </button>
      )}
    </div>
  )
}

function safeJson(text: string): {
  studyId?: unknown
  error?: { code?: unknown }
} | null {
  try {
    return JSON.parse(text) as { studyId?: unknown; error?: { code?: unknown } }
  } catch {
    return null
  }
}
