import type { Job } from 'pg-boss'
import { StudyStatus } from '@prisma/client'
import { QUALITY_QUEUE, PATIENT_PURGE_QUEUE, queue, type QualityJob } from '../lib/queue'
import { withOrg } from '../lib/scope'
import { writeAudit } from '../lib/audit'
import { purgeDuePatients } from '../lib/deletion'
import { getObject } from '../lib/storage'
import { assessImage } from '../lib/quality/image'
import type { QualityReport } from '../lib/quality/assess'
import { deliverStudyWebhook } from '../lib/webhook'

const RETRY_LIMIT = 3

/**
 * Claims a study by moving it to PROCESSING only while it has no quality
 * result. A duplicate or replayed job therefore does no second run.
 */
async function claim(orgId: string, studyId: string) {
  return withOrg(orgId, async (tx) => {
    const study = await tx.ecgStudy.findFirst({
      where: { id: studyId, orgId },
      include: { files: true },
    })
    if (!study || study.qualityCheckedAt) return null

    const claimed = await tx.ecgStudy.updateMany({
      where: { id: studyId, qualityCheckedAt: null },
      data: { status: StudyStatus.PROCESSING },
    })
    return claimed.count === 1 ? study : null
  })
}

async function record(orgId: string, studyId: string, report: QualityReport): Promise<void> {
  const retake = report.verdict === 'retake'
  await withOrg(orgId, async (tx) => {
    await tx.ecgStudy.update({
      where: { id: studyId },
      data: {
        status: retake ? StudyStatus.FAILED : StudyStatus.QUALITY_CHECKED,
        failureCode: retake ? 'quality_too_low' : null,
        quality: report,
        qualityCheckedAt: new Date(),
      },
    })
    await writeAudit(
      tx,
      { orgId, userId: null },
      {
        action: 'study.quality',
        targetType: 'study',
        targetId: studyId,
        meta: {
          verdict: report.verdict,
          reasons:
            report.verdict === 'deferred' ? report.reason : report.reasons.join(',') || 'none',
        },
      },
    )
  })
}

async function recordFailure(orgId: string, studyId: string): Promise<boolean> {
  return withOrg(orgId, async (tx) => {
    const updated = await tx.ecgStudy.updateMany({
      where: { id: studyId, qualityCheckedAt: null },
      data: {
        status: StudyStatus.FAILED,
        failureCode: 'processing_failed',
        qualityCheckedAt: new Date(),
      },
    })
    if (updated.count !== 1) return false
    await writeAudit(
      tx,
      { orgId, userId: null },
      {
        action: 'study.failed',
        targetType: 'study',
        targetId: studyId,
        meta: { stage: 'quality' },
      },
    )
    return true
  })
}

async function processStudy(job: Job<QualityJob>): Promise<void> {
  const { studyId, orgId } = job.data
  const study = await claim(orgId, studyId)
  if (!study) return

  const file = study.files[0]
  if (!file) throw new Error('Study has no stored file')

  // PDF quality needs page rendering (T-010), so it is deferred, not guessed.
  const report: QualityReport =
    file.mime === 'application/pdf'
      ? { verdict: 'deferred', reason: 'pdf_quality_pending' }
      : await assessImage(await getObject(file.storageKey))

  await record(orgId, studyId, report)
  await deliverStudyWebhook(orgId, 'study.quality_checked', studyId, { verdict: report.verdict })
  console.info(`[worker] quality ${studyId} ${report.verdict}`)
}

async function main(): Promise<void> {
  const boss = await queue()

  await boss.work<QualityJob>(
    QUALITY_QUEUE,
    { batchSize: 1, pollingIntervalSeconds: 2 },
    async (jobs: Job<QualityJob>[]) => {
      const job = jobs[0]
      if (!job) return
      try {
        await processStudy(job)
      } catch (error) {
        console.error('[worker] quality failed', job.data.studyId, (error as Error).message)
        if (
          job.retryCount >= RETRY_LIMIT &&
          (await recordFailure(job.data.orgId, job.data.studyId))
        ) {
          await deliverStudyWebhook(job.data.orgId, 'study.failed', job.data.studyId, {
            reason: 'processing_failed',
          })
        }
        throw error
      }
    },
  )

  console.info('[worker] quality worker ready')

  // T-022: hourly sweep. Due requests carry their own executeAfter, so the cron
  // only decides how often we look, never when data is removed.
  await boss.schedule(PATIENT_PURGE_QUEUE, '15 * * * *')
  await boss.work(PATIENT_PURGE_QUEUE, async () => {
    const result = await purgeDuePatients()
    if (result.purged + result.failed > 0) {
      console.info('[worker] purge', result.purged, 'failed', result.failed)
    }
  })
  console.info('[worker] purge worker ready')

  const stop = async () => {
    await boss.stop()
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

main().catch((error) => {
  console.error('[worker] could not start:', (error as Error).message)
  process.exitCode = 1
})
