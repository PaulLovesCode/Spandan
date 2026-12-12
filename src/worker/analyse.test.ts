import { describe, expect, it, vi, beforeEach } from 'vitest'
import { StudyStatus } from '@prisma/client'

const mockCreateRun = vi.fn(async () => ({ id: 'run-1' }))
const mockUpdateStudy = vi.fn(async () => ({}))
const mockWriteAudit = vi.fn((..._args: unknown[]) => Promise.resolve({}))
const mockDeliverWebhook = vi.fn((..._args: unknown[]) => Promise.resolve())

vi.mock('../lib/scope', () => ({
  withOrg: vi.fn(async (_orgId: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      analysisRun: { create: mockCreateRun },
      ecgStudy: { update: mockUpdateStudy },
    }),
  ),
}))

vi.mock('../lib/audit', () => ({
  writeAudit: (...args: [unknown, unknown, unknown]) => mockWriteAudit(...args),
}))

vi.mock('../lib/webhook', () => ({
  deliverStudyWebhook: (...args: [unknown, unknown, unknown, unknown?]) =>
    mockDeliverWebhook(...args),
}))

import { analyseStudy } from './analyse'

describe('analyseStudy worker pipeline', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('runs OCR, triage, persists analysis_run, and fires study.analysed webhook for images', async () => {
    const res = await analyseStudy(
      'org-1',
      'study-1',
      [{ id: 'f-1', mime: 'image/jpeg', storageKey: 'k1.jpg' }],
      { verdict: 'deferred', reason: 'pdf_quality_pending' },
      {
        loadFile: async () => Buffer.from('img'),
        ocrProvider: async () => 'HR 72 bpm\nPR 160 ms\nQRS 90 ms',
      },
    )

    expect(res).toEqual({ analysisRunId: 'run-1', triageLevel: 'green' })
    expect(mockCreateRun).toHaveBeenCalledTimes(1)
    expect(mockUpdateStudy).toHaveBeenCalledWith({
      where: { id: 'study-1' },
      data: { status: StudyStatus.ANALYSED },
    })
    expect(mockWriteAudit).toHaveBeenCalledTimes(1)
    expect(mockDeliverWebhook).toHaveBeenCalledWith('org-1', 'study.analysed', 'study-1', {
      analysisRunId: 'run-1',
      triageLevel: 'green',
    })
  })

  it('parses CSV signal, calls Python ECG service, runs triage, and fires webhook', async () => {
    const csv = 'I,II\n0.1,0.2\n0.3,0.4\n'
    const callEcgService = vi.fn(async () => ({
      status: 'analysed' as const,
      measurements: { hr: 35 },
      findings: [],
      model: { name: 'baseline', version: '0.1.0' },
    }))

    const res = await analyseStudy(
      'org-1',
      'study-2',
      [{ id: 'f-2', mime: 'text/csv', storageKey: 'k2.csv', originalName: 'ecg.csv' }],
      { verdict: 'deferred', reason: 'pdf_quality_pending' },
      {
        loadFile: async () => Buffer.from(csv),
        callEcgService,
      },
    )

    expect(callEcgService).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ analysisRunId: 'run-1', triageLevel: 'red' })
    expect(mockDeliverWebhook).toHaveBeenCalledWith('org-1', 'study.analysed', 'study-2', {
      analysisRunId: 'run-1',
      triageLevel: 'red',
    })
  })
})
