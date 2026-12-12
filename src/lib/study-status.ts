/** Shared status copy for a study row (consumer history, clinic list, timeline). */
export const STUDY_STATUS: Record<string, { label: string; badge: string }> = {
  UPLOADED: { label: 'Queued for quality check', badge: 'badge-neutral' },
  PROCESSING: { label: 'Checking quality', badge: 'badge-brand' },
  QUALITY_CHECKED: { label: 'Quality checked', badge: 'badge-brand' },
  ANALYSED: { label: 'Analysis ready — not reviewed', badge: 'badge-warn' },
  FAILED: { label: 'Could not be processed', badge: 'badge-danger' },
}

export function studyStatusFor(study: { status: string; failureCode: string | null }) {
  if (study.status === 'FAILED' && study.failureCode === 'quality_too_low') {
    return { label: 'Retake needed', badge: 'badge-danger' }
  }
  return STUDY_STATUS[study.status] ?? { label: 'Unknown status', badge: 'badge-neutral' }
}
