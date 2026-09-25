-- CreateTable
CREATE TABLE "WorkoutProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "disciplines" TEXT[] NOT NULL,
    "styles" JSONB NOT NULL,
    "goal" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "daysPerWeek" INTEGER NOT NULL,
    "sessionMinutes" INTEGER NOT NULL,
    "location" TEXT NOT NULL,
    "equipment" TEXT[] NOT NULL,
    "injuries" TEXT[] NOT NULL,
    "injuryNotes" TEXT,
    "painLevel" INTEGER NOT NULL DEFAULT 0,
    "fullWorkoutGenerationsCount" INTEGER NOT NULL DEFAULT 0,
    "lastFullWorkoutGenerationAt" TIMESTAMP(3),
    "dailyExerciseSwapsCount" INTEGER NOT NULL DEFAULT 0,
    "lastExerciseSwapAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "profileSnapshot" JSONB NOT NULL,
    "summary" TEXT,
    "notes" JSONB NOT NULL,
    "days" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutPlan_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "UsageQuota"
    ADD COLUMN "fullWorkoutGenerationsCount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "lastFullWorkoutGenerationAt" TIMESTAMP(3),
    ADD COLUMN "dailyExerciseSwapsCount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "lastExerciseSwapAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutProfile_userId_key" ON "WorkoutProfile"("userId");
CREATE INDEX "WorkoutPlan_userId_status_idx" ON "WorkoutPlan"("userId", "status");

-- AddForeignKey
ALTER TABLE "WorkoutProfile" ADD CONSTRAINT "WorkoutProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;