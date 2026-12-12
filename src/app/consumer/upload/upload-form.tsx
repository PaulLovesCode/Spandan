'use client'

import { useState, type ChangeEvent } from 'react'
import Link from 'next/link'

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
      <div className="grid gap-3 rounded-card border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">Report received</h2>
        <p className="text-sm text-ink-muted">
          Your file is stored securely. A quality check runs next. Automated analysis is not enabled
          yet, so no result has been produced.
        </p>
        <p className="text-xs text-ink-muted">Reference {state.studyId}</p>
        <Link href="/consumer" className="w-fit rounded border border-line px-4 py-2 text-sm">
          Back to your reports
        </Link>
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <label htmlFor="ecg-file" className="text-sm font-medium">
          ECG report file
        </label>
        <input
          id="ecg-file"
          name="file"
          type="file"
          accept="application/pdf,image/*"
          capture="environment"
          onChange={choose}
          aria-describedby="ecg-file-help"
          className="rounded border border-line bg-surface px-3 py-2 text-sm"
        />
        <p id="ecg-file-help" className="text-xs text-ink-muted">
          PDF, or a clear photo of the printed report. Up to 20 MB. Photos keep the report itself;
          nothing outside the scan is used.
        </p>
      </div>

      {state.phase === 'uploading' ? (
        <div className="grid gap-1">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.progress}
            aria-label="Upload progress"
            className="h-2 overflow-hidden rounded bg-surface-muted"
          >
            <div className="h-full bg-ink" style={{ width: `${state.progress}%` }} />
          </div>
          <p className="text-xs text-ink-muted">Uploading… {state.progress}%</p>
        </div>
      ) : null}

      {state.phase === 'error' ? (
        <div className="grid gap-2">
          <p role="alert" className="text-sm text-triage-red">
            {state.message}
          </p>
          <button
            type="button"
            onClick={start}
            className="w-fit rounded border border-line px-4 py-2 text-sm font-medium hover:bg-surface-muted"
          >
            Try again
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={state.phase === 'uploading' || !file}
          className="w-fit rounded bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {state.phase === 'uploading' ? 'Uploading…' : 'Upload report'}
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
