import { PgBoss } from 'pg-boss'

export const QUALITY_QUEUE = 'study-quality'
export const QUALITY_DEAD_QUEUE = 'study-quality-dead'
export const PATIENT_PURGE_QUEUE = 'patient-purge'

export type QualityJob = { studyId: string; orgId: string }

let bossPromise: Promise<PgBoss> | null = null

async function startBoss(): Promise<PgBoss> {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is not configured')

  const boss = new PgBoss({ connectionString, schema: 'pgboss' })
  boss.on('error', (error: Error) => console.error('[queue]', error.message))
  await boss.start()
  await boss.createQueue(QUALITY_DEAD_QUEUE, { retryLimit: 0 })
  // T-022: a purge that fails (storage or DB) is retried on the next hourly run
  // as well, so a single job retry is enough.
  await boss.createQueue(PATIENT_PURGE_QUEUE, { retryLimit: 1 })
  await boss.createQueue(QUALITY_QUEUE, {
    retryLimit: 3,
    retryDelay: 30,
    retryBackoff: true,
    // A killed worker's job is retried after this window.
    expireInSeconds: 120,
    deadLetter: QUALITY_DEAD_QUEUE,
  })
  return boss
}

/** One client per process; the web app and the worker each hold one. */
export function queue(): Promise<PgBoss> {
  bossPromise ??= startBoss()
  return bossPromise
}

export async function enqueueQuality(job: QualityJob): Promise<void> {
  await (await queue()).send(QUALITY_QUEUE, job, { singletonKey: job.studyId })
}
