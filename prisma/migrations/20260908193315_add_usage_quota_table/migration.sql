-- CreateTable
CREATE TABLE "UsageQuota" (
    "mobile" TEXT NOT NULL,
    "fullDietGenerationsCount" INTEGER NOT NULL DEFAULT 0,
    "lastFullDietGenerationAt" TIMESTAMP(3),
    "dailyMealSwapsCount" INTEGER NOT NULL DEFAULT 0,
    "lastMealSwapAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageQuota_pkey" PRIMARY KEY ("mobile")
);
