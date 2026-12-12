import { z } from 'zod'

/**
 * ADR-011: one JSON shape for every signal input, so analysis never branches on
 * file format. Values are millivolts; per-lead gain and baseline keep the
 * conversion back to the source ADC units lossless.
 */
export const canonicalSignalSchema = z
  .object({
    leads: z.array(z.string().min(1)).min(1),
    samplingRateHz: z.number().positive(),
    units: z.literal('mV'),
    samples: z.array(z.array(z.number().finite()).min(1)).min(1),
    durationSeconds: z.number().positive(),
    calibration: z.object({
      gains: z.array(z.number().positive()).min(1),
      baselines: z.array(z.number().finite()).min(1),
    }),
    provenance: z.object({
      format: z.enum(['wfdb', 'csv']),
      source: z.string().min(1),
      notes: z.array(z.string()),
    }),
  })
  .superRefine((signal, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message })

    if (signal.samples.length !== signal.leads.length) {
      issue(['samples'], 'One sample array is required per lead')
    }
    if (signal.calibration.gains.length !== signal.leads.length) {
      issue(['calibration', 'gains'], 'One gain is required per lead')
    }
    if (signal.calibration.baselines.length !== signal.leads.length) {
      issue(['calibration', 'baselines'], 'One baseline is required per lead')
    }

    const sampleCount = signal.samples[0]?.length ?? 0
    signal.samples.forEach((lead, index) => {
      if (lead.length !== sampleCount)
        issue(['samples', index], 'All leads must have the same length')
    })
    if (sampleCount === 0) return

    const expected = sampleCount / signal.samplingRateHz
    if (Math.abs(signal.durationSeconds - expected) > 0.001) {
      issue(['durationSeconds'], 'Duration must equal samples / sampling rate')
    }
  })

export type CanonicalSignal = z.infer<typeof canonicalSignalSchema>

export type SignalFormat = 'wfdb' | 'csv' | 'xml_scp' | 'dicom'

export type SignalError = {
  code: 'unsupported_format' | 'malformed_header' | 'malformed_csv' | 'invalid_signal'
  message: string
  line?: number
  field?: string
}

export type SignalParseResult =
  { ok: true; signal: CanonicalSignal } | { ok: false; error: SignalError }

/** Parsers build a plain object; this is the single gate before it leaves lib. */
export function finalizeSignal(candidate: unknown): SignalParseResult {
  const parsed = canonicalSignalSchema.safeParse(candidate)
  if (parsed.success) return { ok: true, signal: parsed.data }
  const first = parsed.error.issues[0]
  const field = first?.path.join('.')
  return {
    ok: false,
    error: {
      code: 'invalid_signal',
      message: first?.message ?? 'Signal did not validate',
      ...(field ? { field } : {}),
    },
  }
}
