-- AlterEnum
ALTER TYPE "StudyStatus" ADD VALUE 'QUALITY_CHECKED';

-- AlterTable
ALTER TABLE "ecg_study" ADD COLUMN     "failureCode" TEXT,
ADD COLUMN     "quality" JSONB,
ADD COLUMN     "qualityCheckedAt" TIMESTAMP(3);
