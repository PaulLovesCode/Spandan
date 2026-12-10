-- CreateTable
CREATE TABLE "ecg_file" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "pageCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ecg_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ecg_file_storageKey_key" ON "ecg_file"("storageKey");

-- CreateIndex
CREATE INDEX "ecg_file_orgId_createdAt_idx" ON "ecg_file"("orgId", "createdAt");

-- CreateIndex
CREATE INDEX "ecg_file_studyId_idx" ON "ecg_file"("studyId");

-- CreateIndex
CREATE INDEX "ecg_file_orgId_sha256_idx" ON "ecg_file"("orgId", "sha256");

-- AddForeignKey
ALTER TABLE "ecg_file" ADD CONSTRAINT "ecg_file_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ecg_file" ADD CONSTRAINT "ecg_file_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ecg_study"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security: docs/ARCHITECTURE.md §7. Files are PHI because the
-- object they point at is the ECG itself.
ALTER TABLE "ecg_file" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ecg_file" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ecg_file_org_isolation" ON "ecg_file"
  USING ("orgId" = app_current_org())
  WITH CHECK ("orgId" = app_current_org());
