# Workout Plan Feature — Backend Development Guide

> **For AI agents:** Read this whole file before touching code. Implement **only the next phase** marked ⬜ in the Progress table. When a phase is done: tick its deliverables, update the Progress table, run `npm test`, give the user an **English commit message**, then **stop and wait** for the user to commit and approve the next phase. Never run git commit/push yourself.

## Progress

| Phase | Title | Status |
|-------|-------|--------|
| B1 | Options config + exercise catalog + `GET /workout-profile/options` | ☑ |
| B2 | `WorkoutProfile` model + GET/PUT profile | ⬜ |
| B3 | AI plan generation (`WorkoutPlan`, prompt, AI client, quota, medical referral) | ⬜ |
| B4 | Active plan / history / delete endpoints | ⬜ |
| B5 | Exercise swap (catalog-based, no AI) | ⬜ |
| B6 | Account-deletion quota persistence, docs, Postman | ⬜ |

Last completed phase: **B1** · Next phase: **B2**

---

## 1. Scenario

FitSho already has onboarding (`DietProfile`: age, height, weight, gender, goal, activity, exercise info) and an AI weekly diet plan. This feature adds an **AI-generated weekly workout plan**.

1. User opens the new **Workout** tab in the app.
2. Precondition: a `DietProfile` must exist (age/gender/height/weight/BMI are read from it, never asked again). If missing → `400 ValidationError('Complete your diet profile first')`.
3. If the user has no `WorkoutProfile`, the app shows a 5-step wizard:
   1. **Disciplines** — 1 or 2 of: bodybuilding, fitness, corrective, cardio, flexibility.
   2. **Style** — exactly one style per chosen discipline (list + Persian description from API).
   3. **Goal** — one goal; only goals compatible with the chosen disciplines are allowed.
   4. **Conditions** — level, days per week (2–6), session minutes, location (gym/home), equipment.
   5. **Injuries** — none, or a list of injury ids + pain level 0–10 + free Persian notes.
4. User taps **Generate** → backend builds a prompt from DietProfile + WorkoutProfile + a **filtered exercise catalog**, calls the AI, validates, stores the plan as the active plan, archives the previous one.
5. **Medical referral:** if `painLevel >= 7`, or any selected injury has `requiresReferral: true`, generation is refused with `422 MEDICAL_REFERRAL_REQUIRED`. The app shows "consult a doctor/physiotherapist first".
6. User sees the plan: 7 days, rest days marked, each training day has warm-up, main exercises, cool-down.
7. User can **swap** one exercise (server picks an alternative from the catalog, persists it).
8. Every generated plan remains in **history** (archived), viewable and deletable.
9. Quotas (independent from diet quotas): **3 full generations per 7 days**, **5 exercise swaps per Tehran day**.
10. Editing the workout profile returns `shouldRegeneratePlan: true` when disciplines, styles, goal, level, daysPerWeek, location, equipment or injuries changed.

Out of scope (decided): "done" logging, workout reminders, calorie coupling with diet, exercise images/videos, paid tiers (everything free; keep `isAvailable: true`).
Data in WorkoutProfile is independent: if it contradicts onboarding (e.g. different days), **WorkoutProfile wins**; never sync back to DietProfile.

## 2. Architecture rules

Follow existing conventions exactly (see README.md): Clean Architecture (`application` use cases, `infrastructure` Prisma/AI, `interfaces/http` controllers/routes), ES modules, English code/comments, Persian user-facing labels/AI content, `{ success, data }` envelope, `AppError` subclasses, Tehran time via `application/shared/tehranTime.js`, `PersianTextGuard` for free-text fields, TDD with Jest.

New folders:
```
src/application/workout/
  workoutOptionsConfig.js      # disciplines, styles, goals, levels, locations, equipment, injuries
  exerciseCatalog.js           # static exercise catalog
  WorkoutOptionsService.js
  WorkoutProfileUseCases.js    # Get / Update
  WorkoutPlanPromptBuilder.js
  IWorkoutPlanGenerator.js
  WorkoutPlanUseCases.js       # Generate / GetActive / List / Delete
  SwapExerciseUseCase.js
  exerciseFilter.js            # catalog filtering shared by prompt + swap
  formatWorkout*.js
src/infrastructure/ai/WorkoutPlanAiClient.js
src/infrastructure/database/WorkoutProfileRepository.js
src/infrastructure/database/WorkoutPlanRepository.js
src/interfaces/http/controllers/workoutController.js
src/interfaces/http/routes/workoutProfile.js, workoutPlans.js
```

## 3. Domain data (config)

### 3.1 Disciplines and styles (`workoutOptionsConfig.js`)
Each item: `{ id, label (fa), description (fa, 1–2 sentences) }`. Styles also carry `disciplineId`, `minDays`, `maxDays`, `levels` (allowed levels).

| Discipline | Styles (id → meaning) |
|---|---|
| `bodybuilding` | `full_body` (whole body each session, 2–3 days, beginners), `upper_lower` (4 days), `push_pull_legs` (3 or 6 days), `bro_split` (one muscle group per day, 5 days, intermediate+), `phul` (power + hypertrophy, 4 days, intermediate+), `strength_5x5` (heavy compound lifts, 3 days) |
| `fitness` | `hiit`, `circuit`, `functional`, `bodyweight`, `cross_training` |
| `corrective` | `low_back_disc`, `knee_care`, `shoulder_care`, `neck_posture` (forward head / upper-crossed), `kyphosis_lordosis`, `flat_feet` |
| `cardio` | `walking_progression`, `couch_to_5k`, `liss`, `interval_cardio` |
| `flexibility` | `stretching`, `mobility`, `yoga_basic`, `pilates_basic` |

Rules: max 2 disciplines; one style per chosen discipline; `daysPerWeek` must be within the chosen styles' `[minDays, maxDays]` intersection when 1 discipline; with 2 disciplines the total days limit is 2–6 and the AI distributes (corrective/flexibility may be added as extra blocks inside sessions instead of separate days).

### 3.2 Goals
`muscle_gain`, `fat_loss`, `strength`, `general_fitness`, `endurance`, `pain_relief`, `posture_correction`, `flexibility`.
Each goal has `compatibleDisciplines`. Example: `pain_relief` → corrective, flexibility; `muscle_gain` → bodybuilding, fitness. Valid goal = compatible with **at least one** chosen discipline.

### 3.3 Other options
- `levels`: `beginner`, `intermediate`, `advanced`.
- `sessionMinutes`: allowed values `[20, 30, 45, 60, 75, 90]`.
- `locations`: `gym`, `home`.
- `equipment`: `none` (bodyweight), `dumbbell`, `barbell`, `kettlebell`, `resistance_band`, `pullup_bar`, `bench`, `machine`, `cable`, `mat`, `treadmill`, `stationary_bike`, `jump_rope`. When `location = gym`, assume full gym equipment regardless of the list.
- `injuries`: `{ id, label, description, requiresReferral }`. Ids: `low_back_disc`, `low_back_pain`, `neck_disc`, `knee`, `shoulder`, `elbow`, `wrist`, `ankle`, `hip`, `heart_condition` (requiresReferral: true), `hypertension`, `pregnancy` (requiresReferral: true), `recent_surgery` (requiresReferral: true).

### 3.4 Exercise catalog (`exerciseCatalog.js`) — the core safety mechanism
Static, versioned in git (no DB table). ~150 entries. The AI may **only** use ids from the catalog; the server rejects anything else. Swaps never call the AI.

Entry shape:
```js
{
  id: 'db_bench_press',            // snake_case, stable forever (clients/plans reference it)
  name: 'پرس سینه دمبل',
  category: 'strength',            // strength | cardio | mobility | corrective | stretch | warmup
  pattern: 'horizontal_push',      // squat, hinge, lunge, horizontal_push, vertical_push, horizontal_pull, vertical_pull, carry, core_anti_extension, core_rotation, isolation, locomotion, mobility, stretch
  primaryMuscle: 'chest',          // chest, back, shoulders, biceps, triceps, quads, hamstrings, glutes, calves, core, full_body, cardio, neck, hips
  secondaryMuscles: ['triceps', 'shoulders'],
  equipment: ['dumbbell', 'bench'],// all required; [] or ['none'] = bodyweight
  locations: ['gym', 'home'],
  levels: ['beginner', 'intermediate', 'advanced'],
  disciplines: ['bodybuilding', 'fitness'],
  contraindications: ['shoulder'], // injury ids this exercise must be excluded for
  cue: 'آرنج‌ها ۴۵ درجه، کنترل در پایین',  // short Persian execution cue
}
```
Coverage requirements: every primaryMuscle × location has ≥3 options; each corrective style has ≥8 dedicated exercises (e.g. `mcgill_curl_up`, `bird_dog`, `side_plank_knee`, `cat_camel`, `chin_tuck`, `wall_angel`, `glute_bridge`, `terminal_knee_extension`, `band_external_rotation`, `short_foot`); warm-up and stretch/cool-down items for every body region; cardio items with time-based dosing.
Write a unit test asserting: unique ids, valid enum values, coverage minimums, every corrective style resolvable.

`exerciseFilter.js` → `filterCatalog({ disciplines, level, location, equipment, injuries })` returns allowed entries: discipline overlap (warmup/stretch/corrective/mobility always allowed), level included, location included, equipment ⊆ available (gym = all), and no contraindication ∩ injuries.

---

## Phase B1 — Options + catalog ☑

**Deliverables**
- [x] `workoutOptionsConfig.js` with all lists above (Persian labels/descriptions).
- [x] `exerciseCatalog.js` (~150 entries) + `exerciseFilter.js`.
- [x] `WorkoutOptionsService.getOptions()` returns `{ disciplines, styles, goals, levels, sessionMinutes, locations, equipment, injuries, maxDisciplines: 2, minDaysPerWeek: 2, maxDaysPerWeek: 6 }`; every item has `isAvailable: true`.
- [x] `GET /api/v1/workout-profile/options` (auth).
- [x] Unit tests: catalog integrity, filter logic (injury exclusion, home + no equipment, level).

---

## Phase B2 — WorkoutProfile ⬜

**Prisma** (new migration `add_workout_profile`):
```prisma
model WorkoutProfile {
  id                           String    @id @default(uuid())
  userId                       String    @unique
  user                         User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  disciplines                  String[]
  styles                       Json      // { [disciplineId]: styleId }
  goal                         String
  level                        String
  daysPerWeek                  Int
  sessionMinutes               Int
  location                     String
  equipment                    String[]
  injuries                     String[]
  injuryNotes                  String?
  painLevel                    Int       @default(0)
  fullWorkoutGenerationsCount  Int       @default(0)
  lastFullWorkoutGenerationAt  DateTime?
  dailyExerciseSwapsCount      Int       @default(0)
  lastExerciseSwapAt           DateTime?
  createdAt                    DateTime  @default(now())
  updatedAt                    DateTime  @updatedAt
}
```
Add `workoutProfile WorkoutProfile?` to `User`.

**Endpoints**
- `GET /api/v1/workout-profile` → 404 if none.
- `PUT /api/v1/workout-profile` → upsert. Body = all fields above except counters.

**Validation (`UpdateWorkoutProfileUseCase`)**
- DietProfile must exist (else 400).
- `disciplines`: array, 1–2 unique known ids.
- `styles`: object with exactly one key per chosen discipline, style belongs to that discipline, level allowed by style.
- `goal` compatible with ≥1 discipline.
- `level`, `location`, `sessionMinutes` in allowed lists; `daysPerWeek` integer 2–6 (and within style range if single discipline).
- `equipment`: array of known ids (may be empty when `location = gym`; for home, empty = bodyweight).
- `injuries`: array of known ids (empty = none). `painLevel` integer 0–10, must be 0 when no injuries. `injuryNotes` optional, ≤500 chars, `PersianTextGuard`.
- Response = formatted profile + `shouldRegeneratePlan` (true when an existing profile had any plan-affecting field changed and an active workout plan exists).
- On first creation, restore quota counters from `UsageQuota` by mobile (same as diet, see `UpdateDietProfileUseCase`).

**Tests:** unit (validation matrix) + integration (GET 404, PUT create/update, invalid combos).

---

## Phase B3 — Plan generation ⬜

**Prisma** (migration `add_workout_plan`):
```prisma
model WorkoutPlan {
  id          String   @id @default(uuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  status      String   @default("active")   // active | archived
  profileSnapshot Json                       // disciplines, styles, goal, level, daysPerWeek, injuries at generation time
  summary     String?
  notes       Json                           // { progression: string, safety: string[] }
  days        Json
  createdAt   DateTime @default(now())
  @@index([userId, status])
}
```
Add `workoutPlans WorkoutPlan[]` to `User`.

**Plan JSON (`days`)** — exactly 7 entries, `saturday`..`friday` (reuse `WEEK_DAYS`):
```json
{
  "day": "saturday",
  "isRest": false,
  "title": "بالاتنه — فشاری",
  "focus": ["chest", "shoulders", "triceps"],
  "durationMin": 60,
  "warmup":   [ExerciseItem],
  "main":     [ExerciseItem],
  "cooldown": [ExerciseItem]
}
```
Rest day: `isRest: true`, `title`, empty arrays (optionally 1–2 light mobility items in `cooldown`).
`ExerciseItem`:
```json
{ "itemId": "uuid (server-assigned)", "exerciseId": "db_bench_press", "name": "from catalog (server-filled)",
  "sets": 3, "reps": "8-10", "durationSec": null, "restSec": 90, "rpe": 8, "notes": "Persian tip" }
```
`reps` is a string (`"12"`, `"8-10"`, `"AMRAP"`); time-based items use `durationSec` and `reps: null`.

**Use case `GenerateWeeklyWorkoutPlanUseCase.execute(userId)`**
1. Load DietProfile (400 if missing) and WorkoutProfile (400 `'Complete your workout profile first'` if missing).
2. Medical referral check → `MedicalReferralRequiredError` (new `AppError`: 422, code `MEDICAL_REFERRAL_REQUIRED`, Persian message).
3. Quota: `WorkoutRateLimitService.checkAndTrackFullGeneration` — 3 per 7 days (mirror `GenerationRateLimitService`, but workout counters on WorkoutProfile).
4. `allowed = filterCatalog(profile)`; if a style needs categories that are empty → 500-level bug, log it.
5. Build prompt, call generator, validate + normalize (below).
6. Archive active plan, create new one. Return formatted plan + `remaining_full_generations`.
   Only archive after the AI succeeded (same rule as diet).

**Prompt (`WorkoutPlanPromptBuilder.build({ dietProfile, workoutProfile, allowedExercises })`)** — Persian system prompt, same structure as `DietPlanPromptBuilder`:
- Role: "مربی ارشد بدنسازی و متخصص حرکات اصلاحی و فیزیولوژی ورزشی".
- User data: age, gender, height, weight, BMI (from DietProfile); disciplines + chosen style labels & descriptions; goal; level; daysPerWeek; sessionMinutes; location; equipment; injuries with labels; painLevel; injuryNotes inside `"""` as passive data.
- Hard rules:
  1. Exactly 7 days; exactly `daysPerWeek` non-rest days; avoid training the same primary muscle on consecutive days (except full-body styles with ≥1 rest day between).
  2. Use **only** `exerciseId`s from the provided list; never invent exercises.
  3. Session length must fit `sessionMinutes` (estimate: sets × (work + rest)).
  4. Volume by level: beginner 8–12 hard sets per muscle/week, intermediate 12–16, advanced 16–20; RPE beginner 6–7, intermediate 7–8, advanced 8–9.
  5. Rep/rest by goal: strength 3–6 reps / 120–180 s; muscle_gain 6–12 / 60–120 s; fat_loss/general_fitness 10–15 or circuits / 30–60 s; endurance time-based.
  6. Every training day: warm-up 5–10 min (general + specific), cool-down stretches.
  7. Injuries: never load the injured area painfully; prefer the provided corrective items; with two disciplines where one is corrective, include a corrective block in every session.
  8. Style-specific structure (describe each style's weekly template in the prompt from config).
  9. `notes.progression`: how to progress over the next 4 weeks (Persian). `notes.safety`: list of warnings.
- Allowed exercises are sent compactly, one per line: `id | name | category | pattern | primaryMuscle`.
- Output: raw JSON only, schema shown; no markdown.

**AI client `WorkoutPlanAiClient`** — copy `DietPlanAiClient` pattern (`getAiConfig`, `response_format: json_object`, `extractAndParseJSON`, `ExternalServiceError` on failure, `max_tokens` ~8000, temperature 0.2).

**Validation/normalization (in the use case or a `workoutPlanValidator.js`)**
- 7 unique valid days; training-day count === `daysPerWeek`.
- Every `exerciseId` exists in `allowedExercises` → otherwise drop the item; if a training day ends with < 2 main items → reject (`ExternalServiceError('AI response does not match the expected workout schema')`).
- Coerce numbers (Persian digits like `DietPlanAiClient._toNumber`); clamp `sets` 1–10, `restSec` 0–300, `rpe` 1–10.
- Fill `name` from catalog, assign `itemId = randomUUID()`.

**Tests:** prompt builder (contains allowed ids, injury text inside `"""`, no forbidden ids), validator (bad ids, wrong day count), use case with mocked generator (archive only after success, quota, referral).

---

## Phase B4 — Read / history / delete ⬜

- `GET /api/v1/workout-plans` → active plan + `remaining_full_generations` + `remaining_exercise_swaps` (read-only `calculateCurrentLimits`). 404 when none.
- `GET /api/v1/workout-plans/history?page=1&limit=10` → `{ items, pagination }` (same shape as diet history; limit ≤ 50). Includes active and archived, newest first.
- `DELETE /api/v1/workout-plans/:id` → owner only, 404 otherwise.
Route order: `/generate`, `/history` before `/:id`.
Tests: integration for all three.

---

## Phase B5 — Exercise swap ⬜

`POST /api/v1/workout-plans/:id/swap-exercise` body `{ day, itemId }`.
1. Plan must belong to user and be `active` (else 404 / 400).
2. Quota: 5 swaps per **Tehran day** (`getTehranDateParts().dateKey`, like the fixed diet logic).
3. Find the item; candidates = `filterCatalog(currentWorkoutProfile)` where `primaryMuscle` and `category` match the old exercise, prefer same `pattern`, excluding every exerciseId already used that day.
4. None found → 422 `NO_ALTERNATIVE_EXERCISE`.
5. Pick one at random, keep sets/reps/rest/rpe, replace `exerciseId`, `name`, `notes = cue`, new `itemId`; persist the updated `days` JSON.
6. Response: `{ item, remaining_exercise_swaps }`.
Tests: unit (candidate selection, exclusion of duplicates/contraindications), integration (persisted change, quota 429).

---

## Phase B6 — Wrap-up ⬜

- `DeleteAccountUseCase`: also persist workout counters. Extend `UsageQuota` model with `fullWorkoutGenerationsCount`, `lastFullWorkoutGenerationAt`, `dailyExerciseSwapsCount`, `lastExerciseSwapAt` (migration) and restore them in `UpdateWorkoutProfileUseCase` on first creation.
- README: new models, endpoints, error codes (`MEDICAL_REFERRAL_REQUIRED`, `NO_ALTERNATIVE_EXERCISE`).
- `docs/flutter-client-integration.md`: request/response examples for every workout endpoint.
- Postman collection: add the workout folder.

## Error codes summary
| Code | HTTP | When |
|---|---|---|
| — (ValidationError) | 400 | missing DietProfile / WorkoutProfile, invalid input |
| `MEDICAL_REFERRAL_REQUIRED` | 422 | painLevel ≥ 7 or referral injury |
| `NO_ALTERNATIVE_EXERCISE` | 422 | swap has no candidate |
| `RATE_LIMIT_EXCEEDED` | 429 | generation or swap quota |
| — (ExternalServiceError) | 502 | AI failure / invalid AI output |
