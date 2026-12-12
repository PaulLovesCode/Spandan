-- CreateEnum
CREATE TYPE "ReportKind" AS ENUM ('CONSUMER', 'CLINIC', 'LAB');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'AI_ONLY', 'VERIFIED');

-- CreateEnum
CREATE TYPE "TriageSeverity" AS ENUM ('RED', 'AMBER', 'GREEN', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('CLAIMED', 'RELEASED', 'COMPLETED');

-- AlterTable
ALTER TABLE "review_decision" ADD COLUMN     "changes" JSONB;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "registrationNumber" TEXT;

-- CreateTable
CREATE TABLE "report" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "kind" "ReportKind" NOT NULL,
    "language" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'AI_ONLY',
    "triageLevel" "TriageSeverity" NOT NULL,
    "reviewerUserId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_assignment" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'CLAIMED',
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "review_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_runId_key" ON "report"("runId");

-- CreateIndex
CREATE INDEX "report_orgId_status_triageLevel_createdAt_idx" ON "report"("orgId", "status", "triageLevel", "createdAt");

-- CreateIndex
CREATE INDEX "report_orgId_studyId_idx" ON "report"("orgId", "studyId");

-- CreateIndex
CREATE INDEX "review_assignment_orgId_status_idx" ON "review_assignment"("orgId", "status");

-- CreateIndex
CREATE INDEX "review_assignment_reportId_idx" ON "review_assignment"("reportId");

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ecg_study"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_runId_fkey" FOREIGN KEY ("runId") REFERENCES "analysis_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_reviewerUserId_fkey" FOREIGN KEY ("reviewerUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_assignment" ADD CONSTRAINT "review_assignment_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_assignment" ADD CONSTRAINT "review_assignment_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_assignment" ADD CONSTRAINT "review_assignment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- T-020: one active claim per report. Prisma cannot express a partial unique
-- index, and this is the guard that makes a double claim fail at the database
-- even when two requests race past the application check.
CREATE UNIQUE INDEX "review_assignment_one_active"
  ON "review_assignment"("reportId") WHERE "status" = 'CLAIMED';

-- Reports and assignments are tenant PHI: same fail-closed RLS as ADR-007/017.
ALTER TABLE "report" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "report" FORCE ROW LEVEL SECURITY;
CREATE POLICY "report_org_isolation" ON "report"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

ALTER TABLE "review_assignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "review_assignment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "review_assignment_org_isolation" ON "review_assignment"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

-- A review decision is a clinical record: a correction is a new row, never an
-- edit. DELETE stays allowed so the T-022 patient purge can cascade.
CREATE OR REPLACE FUNCTION review_decision_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'review_decision is append-only'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER review_decision_no_update
  BEFORE UPDATE ON "review_decision"
  FOR EACH ROW EXECUTE FUNCTION review_decision_immutable();
