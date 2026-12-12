-- CreateEnum
CREATE TYPE "DeletionStatus" AS ENUM ('PENDING', 'CANCELLED', 'COMPLETED');

-- CreateTable
CREATE TABLE "deletion_request" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "subjectUserId" TEXT,
    "requestedBy" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "executeAfter" TIMESTAMP(3) NOT NULL,
    "status" "DeletionStatus" NOT NULL DEFAULT 'PENDING',
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "receipt" JSONB,

    CONSTRAINT "deletion_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "deletion_request_orgId_status_executeAfter_idx" ON "deletion_request"("orgId", "status", "executeAfter");

-- CreateIndex
CREATE INDEX "deletion_request_patientId_idx" ON "deletion_request"("patientId");

-- AddForeignKey
ALTER TABLE "deletion_request" ADD CONSTRAINT "deletion_request_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- T-022: one pending erasure request per patient, so a double click cannot
-- schedule two purges. Cancelled and completed rows stay as history.
CREATE UNIQUE INDEX "deletion_request_one_pending"
  ON "deletion_request"("patientId") WHERE "status" = 'PENDING';

-- The request names a patient, so it is tenant PHI: same fail-closed RLS as the
-- clinical tables (ADR-007, ADR-017).
ALTER TABLE "deletion_request" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "deletion_request" FORCE ROW LEVEL SECURITY;
CREATE POLICY "deletion_request_org_isolation" ON "deletion_request"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());
