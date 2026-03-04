-- AlterTable
ALTER TABLE "Scan" ADD COLUMN     "preFilterJson" JSONB,
ADD COLUMN     "filteredOutJson" JSONB;
