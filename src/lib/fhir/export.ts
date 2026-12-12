export const NRCES_DIAGNOSTIC_REPORT_PROFILE =
  'https://nrces.in/ndhm/fhir/r4/StructureDefinition/DiagnosticReportLab'
export const NRCES_OBSERVATION_PROFILE =
  'https://nrces.in/ndhm/fhir/r4/StructureDefinition/Observation'

export type FhirExportInput = {
  studyId: string
  patientRef: string
  effectiveDateTime: string
  issued: string
  conclusion: string
  verified: boolean
  measurements: {
    heartRateBpm?: number
    prIntervalMs?: number
    qrsDurationMs?: number
    qtIntervalMs?: number
    qtcIntervalMs?: number
  }
}

export type FhirCoding = {
  system: string
  code: string
  display: string
}

export type FhirObservation = {
  resourceType: 'Observation'
  id: string
  meta: { profile: string[] }
  status: 'final' | 'preliminary'
  category: Array<{ coding: FhirCoding[] }>
  code: { coding: FhirCoding[]; text: string }
  subject: { reference: string }
  effectiveDateTime: string
  valueQuantity: {
    value: number
    unit: string
    system: string
    code: string
  }
}

export type FhirDiagnosticReport = {
  resourceType: 'DiagnosticReport'
  id: string
  meta: { profile: string[] }
  status: 'final' | 'preliminary'
  category: Array<{ coding: FhirCoding[] }>
  code: { coding: FhirCoding[]; text: string }
  subject: { reference: string }
  effectiveDateTime: string
  issued: string
  result: Array<{ reference: string }>
  conclusion: string
}

export type FhirBundle = {
  resourceType: 'Bundle'
  id: string
  type: 'collection'
  timestamp: string
  entry: Array<{
    fullUrl: string
    resource: FhirDiagnosticReport | FhirObservation
  }>
}

const MEASUREMENT_CODES: Array<{
  key: keyof FhirExportInput['measurements']
  idSuffix: string
  loinc: string
  display: string
  unit: string
  ucum: string
}> = [
  { key: 'heartRateBpm', idSuffix: 'hr', loinc: '8867-4', display: 'Heart rate', unit: 'beats/min', ucum: '/min' },
  { key: 'prIntervalMs', idSuffix: 'pr', loinc: '8625-6', display: 'P-R Interval', unit: 'ms', ucum: 'ms' },
  { key: 'qrsDurationMs', idSuffix: 'qrs', loinc: '8633-0', display: 'QRS duration', unit: 'ms', ucum: 'ms' },
  { key: 'qtIntervalMs', idSuffix: 'qt', loinc: '8634-8', display: 'Q-T interval', unit: 'ms', ucum: 'ms' },
  { key: 'qtcIntervalMs', idSuffix: 'qtc', loinc: '8636-3', display: 'Q-T interval corrected', unit: 'ms', ucum: 'ms' },
]

/** Off by default; enable explicitly via FEATURE_FHIR_EXPORT=true. */
export function isFhirExportEnabled(): boolean {
  return process.env.FEATURE_FHIR_EXPORT === 'true'
}

export function buildFhirBundle(input: FhirExportInput): FhirBundle {
  const status = input.verified ? 'final' : 'preliminary'
  const subjectRef = `Patient/${input.patientRef}`
  const observations: FhirObservation[] = []

  for (const spec of MEASUREMENT_CODES) {
    const value = input.measurements[spec.key]
    if (typeof value !== 'number' || !Number.isFinite(value)) continue
    observations.push({
      resourceType: 'Observation',
      id: `${input.studyId}-${spec.idSuffix}`,
      meta: { profile: [NRCES_OBSERVATION_PROFILE] },
      status,
      category: [
        {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/observation-category',
              code: 'vital-signs',
              display: 'Vital Signs',
            },
          ],
        },
      ],
      code: {
        coding: [{ system: 'http://loinc.org', code: spec.loinc, display: spec.display }],
        text: spec.display,
      },
      subject: { reference: subjectRef },
      effectiveDateTime: input.effectiveDateTime,
      valueQuantity: {
        value,
        unit: spec.unit,
        system: 'http://unitsofmeasure.org',
        code: spec.ucum,
      },
    })
  }

  const report: FhirDiagnosticReport = {
    resourceType: 'DiagnosticReport',
    id: input.studyId,
    meta: { profile: [NRCES_DIAGNOSTIC_REPORT_PROFILE] },
    status,
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v2-0074',
            code: 'LAB',
            display: 'Laboratory',
          },
        ],
      },
    ],
    code: {
      coding: [{ system: 'http://loinc.org', code: '11524-6', display: 'EKG study' }],
      text: '12-Lead ECG AI-Assisted Analysis',
    },
    subject: { reference: subjectRef },
    effectiveDateTime: input.effectiveDateTime,
    issued: input.issued,
    result: observations.map((obs) => ({ reference: `Observation/${obs.id}` })),
    conclusion: input.conclusion,
  }

  return {
    resourceType: 'Bundle',
    id: `bundle-${input.studyId}`,
    type: 'collection',
    timestamp: input.issued,
    entry: [
      { fullUrl: `DiagnosticReport/${report.id}`, resource: report },
      ...observations.map((obs) => ({
        fullUrl: `Observation/${obs.id}`,
        resource: obs,
      })),
    ],
  }
}

export function validateFhirBundle(bundle: FhirBundle): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  if (bundle.resourceType !== 'Bundle') errors.push('Bundle.resourceType must be Bundle')
  if (bundle.type !== 'collection') errors.push('Bundle.type must be collection')
  if (!Array.isArray(bundle.entry) || bundle.entry.length === 0) {
    errors.push('Bundle.entry must contain at least one resource')
    return { valid: false, errors }
  }

  const observationIds = new Set<string>()
  let reportCount = 0

  for (const item of bundle.entry) {
    const res = item.resource
    if (res.resourceType === 'Observation') {
      observationIds.add(`Observation/${res.id}`)
      if (!res.meta.profile.includes(NRCES_OBSERVATION_PROFILE)) {
        errors.push(`Observation/${res.id} missing NRCeS Observation profile`)
      }
      if (!res.code.coding.length) errors.push(`Observation/${res.id} missing code.coding`)
      if (!res.subject.reference) errors.push(`Observation/${res.id} missing subject.reference`)
    } else if (res.resourceType === 'DiagnosticReport') {
      reportCount += 1
      if (!res.meta.profile.includes(NRCES_DIAGNOSTIC_REPORT_PROFILE)) {
        errors.push(`DiagnosticReport/${res.id} missing NRCeS DiagnosticReportLab profile`)
      }
      if (!res.code.coding.length) errors.push(`DiagnosticReport/${res.id} missing code.coding`)
      if (!res.subject.reference) errors.push(`DiagnosticReport/${res.id} missing subject.reference`)
      for (const ref of res.result) {
        if (!observationIds.has(ref.reference) && !bundle.entry.some((e) => e.fullUrl === ref.reference)) {
          errors.push(`DiagnosticReport/${res.id} result reference ${ref.reference} not found in Bundle`)
        }
      }
    }
  }

  if (reportCount !== 1) errors.push('Bundle must contain exactly one DiagnosticReport')

  return { valid: errors.length === 0, errors }
}

export async function pushToAbdmSandbox(
  bundle: FhirBundle,
  options: { endpointUrl?: string; fetchFn?: typeof fetch } = {},
): Promise<{ ok: boolean; status: number; responseId?: string; error?: string }> {
  if (!isFhirExportEnabled()) {
    return { ok: false, status: 403, error: 'fhir_export_disabled' }
  }

  const validation = validateFhirBundle(bundle)
  if (!validation.valid) {
    return { ok: false, status: 422, error: validation.errors.join('; ') }
  }

  const url = options.endpointUrl ?? process.env.ABDM_SANDBOX_URL ?? 'https://abdm.sandbox.example/fhir/Bundle'
  const fetchFn = options.fetchFn ?? fetch

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'content-type': 'application/fhir+json' },
    body: JSON.stringify(bundle),
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    return { ok: false, status: response.status, error: `sandbox_http_${response.status}` }
  }

  const body = (await response.json().catch(() => ({}))) as { id?: string }
  return { ok: true, status: response.status, responseId: body.id }
}
