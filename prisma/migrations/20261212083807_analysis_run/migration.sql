-- CreateTable
CREATE TABLE "analysis_run" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "output" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analysis_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "analysis_run_orgId_studyId_createdAt_idx" ON "analysis_run"("orgId", "studyId", "createdAt");

-- CreateIndex
CREATE INDEX "analysis_run_orgId_createdAt_idx" ON "analysis_run"("orgId", "createdAt");

-- AddForeignKey
ALTER TABLE "analysis_run" ADD CONSTRAINT "analysis_run_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_run" ADD CONSTRAINT "analysis_run_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ecg_study"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- T-019: analysis runs are tenant PHI. RLS is the same fail-closed pattern as
-- the other clinical tables (ADR-007, ADR-017).
ALTER TABLE "analysis_run" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "analysis_run" FORCE ROW LEVEL SECURITY;
CREATE POLICY "analysis_run_org_isolation" ON "analysis_run"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());

-- ADR-008: a run is immutable; re-analysis inserts a new row. DELETE stays
-- allowed so deleting a patient can cascade. A correction is a new run.
CREATE OR REPLACE FUNCTION analysis_run_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'analysis_run is append-only'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER analysis_run_no_update
  BEFORE UPDATE ON "analysis_run"
  FOR EACH ROW EXECUTE FUNCTION analysis_run_immutable();

