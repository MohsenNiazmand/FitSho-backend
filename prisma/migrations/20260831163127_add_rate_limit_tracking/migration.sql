-- AlterTable
ALTER TABLE "DietProfile" ADD COLUMN     "dailyMealSwapsCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fullDietGenerationsCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastFullDietGenerationAt" TIMESTAMP(3),
ADD COLUMN     "lastMealSwapAt" TIMESTAMP(3);
