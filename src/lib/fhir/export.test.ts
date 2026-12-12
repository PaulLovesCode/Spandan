import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildFhirBundle,
  isFhirExportEnabled,
  NRCES_DIAGNOSTIC_REPORT_PROFILE,
  NRCES_OBSERVATION_PROFILE,
  pushToAbdmSandbox,
  validateFhirBundle,
} from './export'

describe('FHIR export', () => {
  afterEach(() => {
    delete process.env.FEATURE_FHIR_EXPORT
  })

  it('is off by default', () => {
    delete process.env.FEATURE_FHIR_EXPORT
    expect(isFhirExportEnabled()).toBe(false)
  })

  it('builds and validates a DiagnosticReport + Observation bundle per NRCeS profiles', () => {
    const bundle = buildFhirBundle({
      studyId: 'study-123',
      patientRef: 'pat-456',
      effectiveDateTime: '2026-12-12T10:00:00Z',
      issued: '2026-12-12T10:05:00Z',
      conclusion: 'AI-assisted analysis: sinus rhythm, 72 bpm. Not reviewed by a doctor.',
      verified: false,
      measurements: {
        heartRateBpm: 72,
        prIntervalMs: 160,
        qrsDurationMs: 88,
        qtIntervalMs: 390,
        qtcIntervalMs: 410,
      },
    })

    const validation = validateFhirBundle(bundle)
    expect(validation.valid).toBe(true)
    expect(validation.errors).toEqual([])
    expect(bundle.entry).toHaveLength(6)
    expect(bundle.entry[0]?.resource.meta.profile).toContain(NRCES_DIAGNOSTIC_REPORT_PROFILE)
    expect(bundle.entry[1]?.resource.meta.profile).toContain(NRCES_OBSERVATION_PROFILE)
  })

  it('refuses ABDM sandbox push when feature flag is off, and succeeds when enabled', async () => {
    const bundle = buildFhirBundle({
      studyId: 'study-123',
      patientRef: 'pat-456',
      effectiveDateTime: '2026-12-12T10:00:00Z',
      issued: '2026-12-12T10:05:00Z',
      conclusion: 'AI-assisted analysis: sinus rhythm.',
      verified: true,
      measurements: { heartRateBpm: 72 },
    })

    const disabled = await pushToAbdmSandbox(bundle)
    expect(disabled).toEqual({ ok: false, status: 403, error: 'fhir_export_disabled' })

    process.env.FEATURE_FHIR_EXPORT = 'true'
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 'abdm-bundle-1' }),
    })

    const pushed = await pushToAbdmSandbox(bundle, {
      endpointUrl: 'https://sandbox.abdm.gov.in/fhir/Bundle',
      fetchFn: fetchMock as unknown as typeof fetch,
    })

    expect(pushed).toEqual({ ok: true, status: 201, responseId: 'abdm-bundle-1' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
