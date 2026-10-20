# Workout Plan Feature — Backend Development Guide

> **For AI agents:** Read this whole file before touching code. B1–B6 are the completed baseline. Implement **all pending B7–B11 revision phases in ascending order in one task**, testing each phase before moving to the next and ticking its deliverables. This backend work publishes the contract that the Flutter agent depends on; finish B7–B10 before Flutter implementation starts. After all phases, run the workout unit/integration tests and `npm test`, report results and an **English commit message**, then stop for review. Never run git commit/push yourself. Keep the Flutter contract identical to `../FitSho/WORKOUT_FEATURE.md`.

## Progress

| Phase | Title | Status |
|-------|-------|--------|
| B1 | Options config + exercise catalog + `GET /workout-profile/options` | ☑ |
| B2 | `WorkoutProfile` model + GET/PUT profile | ☑ |
| B3 | AI plan generation (`WorkoutPlan`, prompt, AI client, quota, medical referral) | ☑ |
| B4 | Active plan / history / delete endpoints | ☑ |
| B5 | Exercise swap (catalog-based, no AI) | ☑ |
| B6 | Account-deletion quota persistence, docs, Postman | ☑ |
| B7–B11 | Revision 2: Session-based plan contract, goals, injury/condition split | ☑ |
| B12 | Widened style day ranges + `recommendedDays` | ☑ |
| B13 | Three-level model (remove `elite` level across DB, seed, and config) | ☑ |
| B14 | Prompt builder overhaul (3-level volume table, split templates, time budget) | ☑ |
| B15 | AI client hardening (max_tokens, length finish_reason, retry, validator) | ☑ |
| B16 | Catalog audit, coverage tests, docs, and operations guide | ☑ |

Implementation complete: **B1–B16**.

## Revision 2 — Flexible workout plan (authoritative next work)

The workout feature has not been released. Change the contract directly; do not add compatibility layers for clients that have never shipped. Preserve useful local/dev history through a data migration as specified below. These requirements supersede conflicting original sections.

### Shared API/data contract (must match Flutter exactly)

**Workout profile request and response**

```json
{
  "disciplines": ["bodybuilding", "fitness"],
  "styles": {"bodybuilding": "full_body", "fitness": "circuit"},
  "primaryGoal": "muscle_gain",
  "secondaryGoal": "endurance",
  "level": "beginner",
  "daysPerWeek": 3,
  "sessionMinutes": 47,
  "location": "home",
  "equipment": ["dumbbell", "bench"],
  "injuryAreas": ["knee", "low_back_disc"],
  "medicalConditions": [],
  "injuryNotes": null,
  "painLevel": 2
}
```

- `primaryGoal` is required. `secondaryGoal` is optional/null, must differ from the primary, and is lower priority. Each selected goal must be compatible with at least one chosen discipline. Maximum two goals total.
- Maximum two unique `injuryAreas`; values are body-region injury ids only. `medicalConditions` is a separate list and is not subject to the two-area limit. `painLevel` is the user's overall pain rating for the selected areas. A `requiresReferral` medical condition or pain level >= 7 blocks generation with 422 `MEDICAL_REFERRAL_REQUIRED`.
- Keep max two disciplines and exactly one style per selected discipline. `bodybuilding` + `fitness` is an explicitly valid pair, not mutually exclusive. When selected together, generation must reflect both selected styles as distinct modalities.
- `GET /workout-profile/options` includes separate `injuryAreas` and `medicalConditions` option arrays; each item includes `id`, Persian `label`, `description`, `isAvailable`, and `requiresReferral` where relevant. `levels` items include short `label` and a separate Persian `description`. Options include suggested `sessionMinutes` plus `minSessionMinutes: 10` and `maxSessionMinutes: 180`.
- `sessionMinutes` is any integer from 10 through 180 inclusive, not only a member of the suggestion list. The suggestions remain convenient UI chips.

**Workout plan and swap contract**

`WorkoutPlan` exposes `sessions`, not weekday-bound `days`. A generated plan contains exactly `daysPerWeek` sessions and no rest-day records. Stable session identifiers and schema:

```json
{
  "sessionId": "session_1",
  "sessionNumber": 1,
  "title": "تمرین فول بادی",
  "focus": ["chest", "back"],
  "durationMin": 47,
  "warmup": [],
  "main": [],
  "cooldown": []
}
```

`sessionId` is exactly `session_${sessionNumber}`; numbering is one-based, contiguous, and follows the generated session order. No weekday names, today assignment, or rest-day entries are generated. Rest/recovery guidance may appear in plan notes, but the user chooses their own calendar schedule.

Swap remains `POST /api/v1/workout-plans/:id/swap-exercise`, with body `{ "sessionId": "session_1", "itemId": "..." }`. Response stays `{ item, remaining_exercise_swaps }`. Find and persist the item in `sessions[sessionId]`; maintain existing active-plan ownership, catalog filtering, duplicate exclusion and quota behavior.

The plan `profileSnapshot` stores `disciplines`, `styles`, `primaryGoal`, `secondaryGoal`, `level`, `daysPerWeek`, `sessionMinutes`, `injuryAreas`, `medicalConditions`, and `painLevel`. History returns that snapshot unchanged so Flutter can show disciplines, days/week and status.

### Revision phases

| Phase | Title | Flutter dependency | Status |
|---|---|---|---|
| B7 | Session-based plan schema, generation, history and swap | none; publish this contract first | ☑ |
| B8 | Prioritized goals and discipline-pair rules | B7 contract | ☑ |
| B9 | Injury-area and medical-condition split | B8 contract | ☑ |
| B10 | Level descriptions and arbitrary session duration | B9 contract | ☑ |
| B11 | Contract docs, Postman and final integration coverage | B7–B10 | ☑ |

## Revision phase B7 — Session-based plan contract ☑

**Files/surfaces:** `schema.prisma` and migration; `WorkoutPlanUseCases.js`; `GenerateWeeklyWorkoutPlanUseCase.js`; `WorkoutPlanPromptBuilder.js`; `workoutPlanValidator.js`; `formatWorkoutPlanForApi.js`; `WorkoutPlanRepository.js`; `SwapExerciseUseCase.js`; workout controllers/routes only if request parsing needs change; unit/integration fixtures.

**Storage/data migration**
- Rename/replace `WorkoutPlan.days Json` with `sessions Json` in Prisma and create a migration. Convert existing local plans by dropping `isRest: true` records and mapping training records in their existing Saturday-first order to `session_1` … `session_N`; preserve each session's title/focus/duration/exercise sections and all plan metadata. Do not discard history.
- Update plan formatters and repositories to read/write `sessions` consistently. No API/client backward compatibility shim is needed because no version has shipped.

**Prompt and validator**
- Prompt requires exactly `workoutProfile.daysPerWeek` ordered sessions, IDs contiguous from `session_1`, no weekday names and no rest records. The user's days/week is a weekly frequency only; never assign actual weekdays.
- Continue rules for allowed catalog ids, exercise normalization, safety, duration limit, warm-up/main/cool-down, style templates, notes and unique exercise ids within a session. Muscle-recovery rules apply between consecutive generated sessions; explain that calendar rest days are scheduled by the user.
- Validator rejects wrong session count, duplicate/missing/non-contiguous session IDs/numbers, day/rest fields, wrong order, duration outside 1..`sessionMinutes`, and training sessions with fewer than two valid main items. Unknown/disallowed exercise IDs are dropped; preserve existing normalization and 502 mapping.
- Generation response continues returning both `remaining_full_generations` and `remaining_exercise_swaps`.

**Swap**
- Validate `sessionId` against the plan's session ids and return 404/validation error for unknown session/item as appropriate. Candidate selection remains same primary muscle/category, prefers same pattern, excludes all exercises already used in that session, and uses current-profile safety filters. Persist only after a candidate exists and quota can be consumed.

**Tests**
- Unit: session prompt/schema; exact N; no weekday/rest output; duplicate/invalid/missing session IDs; duration and existing catalog validation; swap targets correct session and prevents duplicate exercise ids.
- Integration: generate persists exactly N sessions and archives old active plan only after valid AI output; GET active and history return sessions; swap persists by sessionId and enforces quota; delete unchanged.
- Migration test or an explicit migration fixture verifies historical seven-day JSON is converted without losing exercises/history.

## Revision phase B8 — Goals and disciplines ☑

- Prisma `WorkoutProfile`: replace `goal String` with `primaryGoal String` and nullable `secondaryGoal String?`. Update API formatter, use case, repository, profile snapshot, AI prompt and all tests/fixtures.
- Migration copies existing `goal` into `primaryGoal`, leaves `secondaryGoal` null, then removes/renames the old column without losing profiles.
- Validation: primary required and known; secondary optional, known, distinct; each compatible with at least one selected discipline. Maximum one secondary. Primary determines the dominant training outcome; the secondary informs supporting choices and must not override primary volume/intensity decisions.
- Keep max two disciplines and one style per discipline. Add explicit validation/test proving `bodybuilding` + `fitness` with valid styles is allowed. Prompt must mention both style labels and require meaningful coverage of each; do not treat them as synonyms or silently ignore one.
- `_hasPlanAffectingChanges` compares both goals and discipline/style fields. Add validation matrix and generation prompt tests for goal priority and the paired disciplines.

## Revision phase B9 — Injury areas and medical conditions ☑

- Replace the mixed `WorkoutProfile.injuries String[]` contract with `injuryAreas String[]` and `medicalConditions String[]`. Keep existing injury ids as appropriate, but classify each option explicitly. Body-region ids: `low_back_disc`, `low_back_pain`, `neck_disc`, `knee`, `shoulder`, `elbow`, `wrist`, `ankle`, `hip`. Medical-condition ids: `heart_condition`, `hypertension`, `pregnancy`, `recent_surgery`.
- Options response has `injuryAreas` and `medicalConditions` arrays; referral metadata belongs to medical-condition options. Add a clear description for each.
- Migration splits current `injuries` by the defined id sets; fail loudly or report any unknown legacy id rather than silently dropping it. Existing `painLevel` and `injuryNotes` remain.
- Validate each array as unique/known; `injuryAreas.length <= 2`; medical conditions have no two-area cap. Pain must be integer 0–10 and remain 0 when no injury areas are selected (unless product decision is documented and tests changed). Referral check tests only medical conditions marked `requiresReferral`; high pain still blocks independently.
- Update `exerciseFilter` input to exclude exercises contraindicated for any selected injury area. Prompt receives region labels and medical condition labels separately; do not put them together as one undifferentiated injury list. Profile change detection and snapshots include both lists.
- Tests: 0/1/2 areas accepted, 3 rejected; any number of known medical conditions accepted; unknown ids rejected; referral conditions and high pain block generation; contraindicated exercises remain excluded.

## Revision phase B10 — Levels and custom session duration ☑

- In `workoutOptionsConfig.js`, make each level `{ id, label, description }`: short Persian title only in `label` (`مبتدی`, `متوسط`, `پیشرفته`) and experience-duration text in `description` (`کمتر از ۶ ماه سابقه`, etc.). Return both from options. Update Flutter depends on this exact contract.
- Keep `SESSION_MINUTES` as suggested values. Add `MIN_SESSION_MINUTES = 10` and `MAX_SESSION_MINUTES = 180`; options returns both bounds. Profile validation accepts any integer in the inclusive range, including non-chip values, and rejects decimals, strings that do not parse to a single integer, and out-of-range values.
- Prompt uses the exact requested duration; validator continues requiring every session duration to be positive and <= requested session minutes. Include tests for boundaries, arbitrary valid minutes, invalid values, level description payload and duration enforcement.

## Revision phase B11 — Integration/docs/Postman ☑

- Update `docs/flutter-client-integration.md`, README feature/endpoint/error documentation, and Postman workout requests/examples for `sessions`, `sessionId`, `primaryGoal`, `secondaryGoal`, `injuryAreas`, `medicalConditions`, level `description`, and custom duration bounds.
- Add integration coverage for options shape, profile save/read with revised fields, active plan/history session shape, session-based swap, and generation refusal for medical referral. Ensure old fixtures are migrated or updated.
## Revision phase B13 — Remove elite level and merge into advanced ☑

- The `elite` level was removed from `workoutOptionsConfig.js`, `LEVEL_HIERARCHY`, metadata, and exercise seeds. All exercises previously requiring `elite` are now accessible at `advanced`.
- `GET /workout-profile/options` returns exactly three levels: `beginner`, `intermediate`, `advanced`.
- Data migration maps `Exercise.levels`, `WorkoutProfile.level`, and `WorkoutPlan.profileSnapshot` from `elite` to `advanced`.

### Backend completion guardrails

- This revision changes JSON shape and Prisma columns because the feature is not released. Still write a forward migration that preserves local/test data; do not use destructive database reset commands.
- Keep quotas, auth, DietProfile precondition, Persian text guard, ownership checks, catalog-only AI selection, no-AI swap, history pagination and API envelope behavior unchanged unless a revision phase above explicitly changes them.
- Before changing request or response names, check the shared contract at the top of this revision and the Flutter document. Do not add undocumented aliases.

---

> **Historical baseline only:** The original B1–B6 requirements below describe the already implemented version. If any weekday, rest-day, one-goal, combined-injury or fixed-duration requirement conflicts with Revision 2 above, follow Revision 2. Do not restart or re-implement B1–B6.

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

## Phase B2 — WorkoutProfile ☑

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

## Phase B3 — Plan generation ☑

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

## Phase B4 — Read / history / delete ☑

- `GET /api/v1/workout-plans` → active plan + `remaining_full_generations` + `remaining_exercise_swaps` (read-only `calculateCurrentLimits`). 404 when none.
- `GET /api/v1/workout-plans/history?page=1&limit=10` → `{ items, pagination }` (same shape as diet history; limit ≤ 50). Includes active and archived, newest first.
- `DELETE /api/v1/workout-plans/:id` → owner only, 404 otherwise.
Route order: `/generate`, `/history` before `/:id`.
Tests: integration for all three.

---

## Phase B5 — Exercise swap ☑

`POST /api/v1/workout-plans/:id/swap-exercise` body `{ day, itemId }`.
1. Plan must belong to user and be `active` (else 404 / 400).
2. Quota: 5 swaps per **Tehran day** (`getTehranDateParts().dateKey`, like the fixed diet logic).
3. Find the item; candidates = `filterCatalog(currentWorkoutProfile)` where `primaryMuscle` and `category` match the old exercise, prefer same `pattern`, excluding every exerciseId already used that day.
4. None found → 422 `NO_ALTERNATIVE_EXERCISE`.
5. Pick one at random, keep sets/reps/rest/rpe, replace `exerciseId`, `name`, `notes = cue`, new `itemId`; persist the updated `days` JSON.
6. Response: `{ item, remaining_exercise_swaps }`.
Tests: unit (candidate selection, exclusion of duplicates/contraindications), integration (persisted change, quota 429).

---

## Phase B6 — Wrap-up ☑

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

---

## Revision 3 — Production hardening, three-level model, and widened ranges (B12–B16) ☑

### 1. Widened Day Ranges & Recommended Days (B12)
- All styles in `workoutOptionsConfig.js` support wider day ranges (`minDays` .. `maxDays`).
- Every style exposes `recommendedDays` satisfying `minDays <= recommendedDays <= maxDays`.
- Profiles allow any integer within the style range; the UI pre-selects `recommendedDays`.

### 2. Three-Level Model (B13)
- Difficulty levels are exactly three: `beginner` (مبتدی), `intermediate` (متوسط), `advanced` (پیشرفته).
- `elite` has been permanently removed across:
  - `workoutOptionsConfig.js` (`LEVELS`)
  - `exerciseFilter.js` (`LEVEL_HIERARCHY`)
  - `prisma/seedExercises.js` (all exercises normalized)
  - `prisma/seedMetadata.js` (metadata item removed)
  - DB Migration `20261005120000_remove_elite_level` (maps `Exercise.levels`, `WorkoutProfile.level`, and `WorkoutPlan.profileSnapshot` to `advanced`).
  - Admin exercise creation/updates reject `elite` with 400.

### 3. Prompt Builder Overhaul (B14)
- 3-level volume guidelines table (Beginner: 8–12 sets/week RPE 6–7; Intermediate: 12–16 sets/week RPE 7–8; Advanced: 14–20 sets/week RPE 7.5–9).
- Removed all mentions of "حرفه‌ای".
- Conditional split templates selected dynamically by user's chosen `daysPerWeek`.
- Session time-budget rule and two-discipline modality rules explicitly enforced in AI prompt.

### 4. AI Client Hardening & Validator Additions (B15)
- Configurable `max_tokens` (`AI_WORKOUT_MAX_TOKENS`, default 12000, capped at 16384).
- Truncation detection (`finish_reason === 'length'`).
- Exactly **one retry** on truncated completions, invalid JSON, or retryable schema errors; second failure throws 502 `ExternalServiceError`. Quota is consumed only after a successful generation.
- Validator requires non-empty `focus`, enforces minimum main exercises by duration ($\ge 3$ when `sessionMinutes >= 30`, $\ge 2$ otherwise), estimates total session duration, and clamps `durationMin` to estimate when slightly over budget ($\le 1.15 \times \text{sessionMinutes}$).

### 5. Catalog Audit & Consistency (B16)
- Verified coverage across all $5 \times 3 \times 2 = 30$ discipline $\times$ level $\times$ location combinations (all have $\ge 14$ main exercises even with `none` equipment at home).
- Unit test guard `tests/unit/workout/exerciseCatalogCoverage.test.js` prevents regressions.

### Operations Runbook
- **Deploy order**: Deploy backend release before releasing the new Flutter client.
- **Migrations**: Liara / production automatically executes `npx prisma migrate deploy` on startup. The migration `20261005120000_remove_elite_level` runs safely in an isolated transaction.
- **Seeds**: Never run seeds on production. The SQL migration is the authoritative mutation for existing production records.

---

## Revision 4 — Intelligent Generation Pipeline & Deep Safety Validator (Phases W0–W5) ☑

### 1. Safety & Caution Mode (W0)
- `detectLowerLimbCaution(profile)` detects knee/hip/ankle/foot injury areas and parses free-form Persian `injuryNotes` for surgery or orthopedic implant keywords (e.g. `پلاتین`, `جراحی`, `مینیسک`).
- In caution mode, high-impact exercises (plyometrics, box jumps, standard mountain climbers, shadow boxing) are excluded from the allowed catalog.
- `extraContraindications` adds dynamic contraindications without modifying DB seeds.

### 2. Deterministic Weekly Skeleton (W1)
- `buildWeeklyWorkoutSkeleton(profile, catalog)` resolves split templates (`bro_split`, `full_body`, `upper_lower`, `push_pull_legs`) and alternates multi-discipline sessions without duplicate title seeds.
- Pre-allocates candidate exercise shortlists and sets/rest volume levers by duration.
- Enforces style-specific banned mains (e.g. walking in HIIT, rehab bike in LISS).

### 3. Binding Blueprint Prompt (W2)
- Replaced flat catalog with session blueprints and compact fallback exercise pools.
- Explicit realistic time-budget formula and 70% floor rule stated in Persian instructions.
- Style execution rules for yoga (45–90s holds, per-side counted), HIIT (work:rest circuits), and LISS (continuous aerobic block).

### 4. Deep Validator & Time Model (W3)
- Realistic time model: `repsAvg * 3.5 + 8` seconds execution + rest + 60s gym transition overhead per main exercise (+20s for cardio/bodyweight).
- Unilateral poses double duration (`isUnilateralMovement`).
- `durationMin` is always overwritten with the realistic estimate.
- Hard checks: 70% floor (65% for yoga/mobility), 110% ceiling, skeleton slot coverage, no high-impact under caution mode, clone check across sessions.

### 5. Resilient Generation & Fallback Completion (W4)
- Plan-level retry once only when hard issues or duplicate titles occur, appending exact Persian issues to the prompt.
- Keeps an acceptable first plan if retry fails or errors out.
- Code-level fallback completion (`applyWorkoutPlanFallbackCompletion`): auto-completes underfilled plans (50–70% time fill) from skeleton shortlists rather than failing with 502, while never auto-completing safety violations.
- Transient network error retries (exponential backoff) and configurable `AI_WORKOUT_TEMPERATURE`.

### 6. Offline Plan Evaluator (W5)
- Pure offline evaluator (`scripts/evaluateWorkoutPlan.js`) outputs 0–100 quality scores:
  - Time fill (20 pts)
  - Skeleton & slot coverage (25 pts)
  - Injury & impact safety (25 pts)
  - Variety & uniqueness (15 pts)
  - Style fit & structure (15 pts)
- Regression test suite (`tests/unit/workout/evaluateWorkoutPlan.test.js`) runs against fixtures derived from production generation samples.
