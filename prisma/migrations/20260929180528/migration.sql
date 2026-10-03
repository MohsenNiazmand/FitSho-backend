-- AlterTable
ALTER TABLE "UsageQuota" ADD COLUMN     "dailyExerciseSwapsCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fullWorkoutGenerationsCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastExerciseSwapAt" TIMESTAMP(3),
ADD COLUMN     "lastFullWorkoutGenerationAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "WorkoutProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "disciplines" TEXT[],
    "styles" JSONB NOT NULL,
    "primaryGoal" TEXT NOT NULL,
    "secondaryGoal" TEXT,
    "level" TEXT NOT NULL,
    "daysPerWeek" INTEGER NOT NULL,
    "sessionMinutes" INTEGER NOT NULL,
    "location" TEXT NOT NULL,
    "equipment" TEXT[],
    "injuryAreas" TEXT[],
    "medicalConditions" TEXT[],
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
    "sessions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exercise" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "primaryMuscle" TEXT NOT NULL,
    "secondaryMuscles" TEXT[],
    "equipment" TEXT[],
    "locations" TEXT[],
    "levels" TEXT[],
    "disciplines" TEXT[],
    "contraindications" TEXT[],
    "cue" TEXT,
    "gifUrl" TEXT,
    "videoUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isCustomized" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppMetadataItem" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "labelFa" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "icon" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppMetadataItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppMetadataVersion" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppMetadataVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutProfile_userId_key" ON "WorkoutProfile"("userId");

-- CreateIndex
CREATE INDEX "WorkoutPlan_userId_status_idx" ON "WorkoutPlan"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Exercise_key_key" ON "Exercise"("key");

-- CreateIndex
CREATE INDEX "AppMetadataItem_type_isActive_order_idx" ON "AppMetadataItem"("type", "isActive", "order");

-- CreateIndex
CREATE UNIQUE INDEX "AppMetadataItem_type_key_key" ON "AppMetadataItem"("type", "key");

-- AddForeignKey
ALTER TABLE "WorkoutProfile" ADD CONSTRAINT "WorkoutProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
