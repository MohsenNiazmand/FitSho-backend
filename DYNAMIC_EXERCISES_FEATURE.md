# Dynamic Exercises & Sub-sampling Feature (Backend)

This document outlines the development phases for migrating from a static exercise catalog to a dynamic, database-driven catalog with AI prompt sub-sampling.

## Phase B1: Database Schema & Migration (✅ Done)
**Goal:** Define the `Exercise` model in Prisma and apply the migration.
- **Tasks:**
  - Update `schema.prisma` to include the `Exercise` model with all catalog properties (e.g., `key`, `name`, `category`, `primaryMuscle`, arrays for equipment, locations, levels, disciplines, contraindications).
  - Add media fields: `gifUrl` (String?), `videoUrl` (String?), `isActive` (Boolean).
  - Run `prisma migrate dev` to create the SQL migration.
- **Commit Message:** `feat(db): add Exercise model for dynamic exercise catalog`

## Phase B2: Seeding the Database (✅ Done)
**Goal:** Safely move the 1,700+ lines of legacy static data into the new PostgreSQL table.
- **Tasks:**
  - Create a script `scripts/seedExercises.js` that imports `EXERCISE_CATALOG` from `exerciseCatalog.js`.
  - Iterate and insert records into the database using `prisma.exercise.createMany` or `upsert`.
  - Execute the script against the local database.
- **Commit Message:** `chore(workout): seed database with legacy exercise catalog`

## Phase B3: Implement Sub-sampling & Async Filtering (✅ Done)
**Goal:** Modify the core logic to query the database and sample exercises randomly to reduce token usage and increase variety.
- **Tasks:**
  - Refactor `exerciseFilter.js` to an async function that fetches from Prisma.
  - Implement a shuffling/sub-sampling algorithm (e.g., pick 10 warmups, 40 main, 10 cooldowns from the allowed pool).
  - Update `GenerateWeeklyWorkoutPlanUseCase.js` and `SwapExerciseUseCase.js` to await the new filter logic.
  - Update `workoutPlanValidator.js` so the final generated JSON embeds `gifUrl` into the session items sent to the frontend.
- **Commit Message:** `feat(workout): implement db-driven exercise filtering and sub-sampling`

## Phase B4: Update Tests (✅ Done)
**Goal:** Ensure all tests pass with the new async and DB-driven logic.
- **Tasks:**
  - Update unit tests in `exerciseFilter.test.js` to mock Prisma.
  - Update integration tests in `generateWeeklyWorkoutPlanUseCase.test.js` to inject seed exercises before testing generation.
- **Commit Message:** `test(workout): update tests for dynamic exercise catalog`

## Phase B5: Cleanup (✅ Done)
**Goal:** Remove legacy hardcoded files.
- **Tasks:**
  - Delete `src/application/workout/exerciseCatalog.js`.
- **Commit Message:** `refactor(workout): remove legacy static exercise catalog`
