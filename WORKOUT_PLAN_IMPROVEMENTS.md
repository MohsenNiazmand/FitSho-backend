# Workout Plan Improvements — Backend Phases (B12–B16)

> **For AI agents / developers:** Read this whole file before touching code. Implement the phases in ascending order, test each phase before moving to the next, and tick its checklist. Never run `git commit` / `git push` yourself; report the English commit message of each phase and stop for review. Follow `AGENT_GUIDE.md` (TDD, clean architecture, Persian user-facing strings, English code/comments). The Flutter counterpart is `../fitsho/WORKOUT_PLAN_IMPROVEMENTS.md`; the API contract below must match it exactly.

## Why this work exists

1. **Days-per-week is locked for some bodybuilding styles.** In `workoutOptionsConfig.js` several styles have `minDays === maxDays` (`upper_lower` 4–4, `bro_split` 5–5, `phul` 4–4, `strength_5x5` 3–3). With one discipline selected, both the backend validator (`UpdateWorkoutProfileUseCase._validate`) and the Flutter UI use that range, so the user sees a single day chip. Example: bodybuilding + advanced (> 2 years) → only `bro_split` / `ppl` / `upper_lower` / `phul` / `5x5` remain, and the common choice `bro_split` is fixed at 5 days.
2. **The `elite` level is inconsistent.** It exists in config, exercise catalog rows, metadata (`difficulty_level`) and the filter hierarchy, but Flutter hides it. Exercises tagged `elite` only (e.g. `muscle_up`, `pistol_squat`, `depth_jump`, `wall_handstand_push_up`, `hanging_toes_to_bar`) are therefore never offered to any user. Decision: **remove `elite`, merge it into `advanced`.**
3. **The AI prompt has gaps and contradictions**: no volume/RPE rule for `advanced` (rule 10 only knows beginner / intermediate / "حرفه‌ای"), the Bro Split example is 3-day while config says 5-day, no split template for `phul` / `strength_5x5` / `full_body`, no concrete time-budget rule, no per-discipline split when two disciplines are chosen.
4. **AI client robustness**: `max_tokens: 8000` can truncate a 6-session plan; there is no retry for malformed JSON; the validator trusts the AI's own `durationMin`.

## API contract changes (shared with Flutter)

`GET /api/v1/workout-profile/options`:

- `styles[]` keeps `id, disciplineId, label, description, minDays, maxDays, levels, isAvailable` and **adds nullable `recommendedDays` (int)** — must satisfy `minDays <= recommendedDays <= maxDays`. Old clients ignore it.
- `levels[]` contains exactly `beginner`, `intermediate`, `advanced` (no `elite`).
- No other shape changes. Profile request/response and plan/session schema are unchanged.

## Progress

| Phase | Title | Flutter dependency | Status |
|-------|-------|--------------------|--------|
| B12 | Flexible day ranges per style + `recommendedDays` | none (old app benefits immediately) | ☑ |
| B13 | Remove `elite`, merge into `advanced` (config, data, seeds, metadata) | none; FA5 in Flutter | ☑ |
| B14 | Workout prompt rewrite | none | ☐ |
| B15 | AI client + validator hardening | none | ☐ |
| B16 | Catalog consistency audit, docs, Postman, final integration | all | ☐ |

Deployment order: **deploy backend first, then release the Flutter update.**

---

## Phase B12 — Flexible day ranges + `recommendedDays`

**Goal:** no bodybuilding style (or any style) is locked to a single day count unless it genuinely must be.

**Files:** `src/application/workout/workoutOptionsConfig.js`, `WorkoutOptionsService.js`, `WorkoutProfileUseCases.js`, tests under `tests/unit/workout/` and `tests/integration/workout/`.

**Changes**
- Update `STYLES` ranges and add `recommendedDays`:

| Style | Old | New min–max | recommendedDays |
|-------|-----|-------------|-----------------|
| full_body | 2–3 | 2–4 | 3 |
| upper_lower | 4–4 | 2–6 | 4 |
| push_pull_legs | 3–6 | 3–6 | 3 (or 6 for advanced; keep a single number: 3) |
| bro_split | 5–5 | 3–6 | 5 |
| phul | 4–4 | 3–5 | 4 |
| strength_5x5 | 3–3 | 2–4 | 3 |

  Other disciplines' styles keep their ranges; set `recommendedDays` for each (e.g. `hiit` 3, `circuit` 3, `functional` 3, `bodyweight` 3, `cross_training` 4, corrective styles 3, cardio/flexibility styles 3, `couch_to_5k` 3).
- `WorkoutOptionsService.getOptions()` returns `recommendedDays` untouched.
- `_validate` must keep using `[minDays, maxDays]` from config (single source of truth); error message unchanged. Add a config sanity check in tests: for every style, `MIN_DAYS_PER_WEEK <= minDays <= recommendedDays <= maxDays <= MAX_DAYS_PER_WEEK`.
- Existing saved profiles stay valid because ranges only widen. No DB migration.

**Tests**
- Unit: options expose `recommendedDays` for all styles; invariant above; profile with `bro_split` + 3/4/5/6 days accepted, 2 rejected; `upper_lower` 2–6; `strength_5x5` 5 rejected; two-discipline profiles still allow 2–6.
- Integration: `GET /workout-profile/options` shape; `PUT /workout-profile` with the widened ranges.

**Checklist**
- [x] Config ranges + `recommendedDays`
- [x] Validator uses config only
- [x] Tests green

**Commit message**
```
feat(workout): widen style day ranges and expose recommendedDays

Several bodybuilding styles (upper_lower, bro_split, phul, strength_5x5)
had minDays equal to maxDays, so users could not change days per week.
Widen the ranges to realistic values and add a nullable recommendedDays
field to the options payload so clients can highlight the ideal choice.
```

---

## Phase B13 — Remove `elite`, merge into `advanced`

**Goal:** one top level (`advanced`). Every exercise previously reachable at `elite` becomes reachable at `advanced`.

**Files:** `workoutOptionsConfig.js`, `exerciseFilter.js` (`LEVEL_HIERARCHY`), `prisma/seedExercises.js`, `prisma/seedMetadata.js`, `src/application/workout/exerciseCatalog.js` (legacy; verify no `elite`), a new Prisma migration (data only), `AppMetadataService.js` / metadata admin if it validates keys, `EXERCISE_CATALOG_SYNC_FEATURE.md` and `APP_METADATA_FEATURE.md` wording, tests, and the admin panel label (`../fitsho-pannel/lib/features/exercises/presentation/screens/exercises_screen.dart` map entry `'elite'`).

**Changes**
1. **Config:** delete the `elite` entry from `LEVELS`; remove `elite: 4` from `LEVEL_HIERARCHY`. The `advanced` description stays «بیش از ۲ سال سابقه».
2. **Seeds:** in `prisma/seedExercises.js` replace every level array so that `elite` is removed and `advanced` is present exactly once:
   - `["advanced","elite"]` → `["advanced"]`
   - `["intermediate","advanced","elite"]` → `["intermediate","advanced"]`
   - `["beginner","intermediate","advanced","elite"]` → `["beginner","intermediate","advanced"]`
   - `["elite"]` → `["advanced"]` (affects `muscle_up`, `pistol_squat`, `depth_jump`, `wall_handstand_push_up`, `hanging_toes_to_bar`, and any others found by grep). Review these skill-heavy movements: keep them but make sure the prompt/filter never forces them (the AI picks from the pool); optionally mark the hardest ones `isActive: false` if the product owner prefers.
   - Add a unit test that scans the seed data and fails if any level other than `beginner|intermediate|advanced` appears.
3. **Metadata:** remove the `difficulty_level` / `elite` row from `prisma/seedMetadata.js`; in the DB migration delete that row from the metadata table (find the table/model in `schema.prisma`; it is the one `AppMetadataRepository.js` reads).
4. **Data migration** (new folder in `prisma/migrations/<timestamp>_remove_elite_level/migration.sql`), forward-only and non-destructive:
   - `Exercise.levels`: replace `elite` with `advanced` and de-duplicate, e.g.
     `UPDATE "Exercise" SET levels = ARRAY(SELECT DISTINCT CASE WHEN l='elite' THEN 'advanced' ELSE l END FROM unnest(levels) AS l);`
   - `WorkoutProfile.level = 'elite'` → `'advanced'`.
   - `WorkoutPlan.profileSnapshot->>'level' = 'elite'` → `'advanced'` (use `jsonb_set`; confirm the column is `jsonb`, otherwise cast).
   - Delete the `difficulty_level`/`elite` metadata row.
   - Do not use destructive resets. Make the migration idempotent.
5. **Admin exercise validation:** if `AdminExerciseService.js` validates `levels` against an allowed list, drop `elite` there too and reject it with a validation error (add a test).
6. **Docs:** update `EXERCISE_CATALOG_SYNC_FEATURE.md` and `APP_METADATA_FEATURE.md` mentions; note the decision in `WORKOUT_FEATURE.md`.

**Tests**
- `exerciseFilter.test.js` / `workoutOptionsServiceRevision2.test.js`: remove `elite` fixtures; options levels are exactly three; filter with `level: 'advanced'` now returns exercises that used to be elite-only.
- Profile with `level: 'elite'` is rejected with `Invalid fitness level`.
- Seed-data guard test (above); migration fixture test if the repo has a pattern for it.

**Checklist**
- [x] Config + hierarchy
- [x] Seeds rewritten (grep shows zero `elite` in `prisma/` and `src/`)
- [x] Data migration written and verified on a copy of dev data
- [x] Admin validation + panel label
- [x] Tests/docs updated

**Commit message**
```
refactor(workout): remove elite level and merge it into advanced

The elite level was hidden in the app, so exercises tagged elite-only were
never offered to anyone. Drop it from config, filter hierarchy, seeds and
metadata, and add a forward migration that maps Exercise.levels,
WorkoutProfile.level and plan snapshots from elite to advanced.
```

---

## Phase B14 — Workout prompt rewrite

**Files:** `src/application/workout/WorkoutPlanPromptBuilder.js`, `tests/unit/workout/workoutPlanPromptBuilder.test.js`.

**Changes (system prompt, Persian)**
1. **Level volume table** covering exactly the three levels: beginner 8–12 hard sets/muscle/week RPE 6–7; intermediate 12–16, RPE 7–8; advanced 14–20, RPE 7.5–9. Remove the "حرفه‌ای" tier.
2. **Split templates per `daysPerWeek`**, injected conditionally by the builder (only for the selected styles) instead of a generic list:
   - `bro_split`: 3 days (chest+triceps / back+biceps / legs+shoulders), 4, 5 (chest / back / legs / shoulders / arms+abs), 6.
   - `push_pull_legs`: 3 (P/P/L), 4 (P/P/L + upper or repeat), 5, 6 (PPL×2).
   - `upper_lower`: 2–6 alternating, starting with upper.
   - `phul`: power upper / power lower / hypertrophy upper / hypertrophy lower (3 or 5 days: explain the extra session).
   - `strength_5x5`: A/B alternating full-body compound sessions (2–4 days).
   - `full_body`: every session covers all major patterns with varied exercises.
   Remove the contradictory "3-day Bro Split" example.
3. **Time budget rule:** give a deterministic estimate: minutes per exercise ≈ sets × (set time + rest) / 60; require `warmup + main + cooldown` to fit in `sessionMinutes` and the main exercise count to follow a table (e.g. ≤ 30 min: 3–4 main; 31–45: 4–5; 46–75: 5–6; > 75: 6–8). `durationMin` must be the computed estimate, not simply echo `sessionMinutes`.
4. **Two-discipline rule:** state which sessions carry which discipline (e.g. bodybuilding sessions with a fitness finisher block, or alternate emphasis) and require both styles' templates to be visible in the plan. Corrective/flexibility work goes into warm-up/cool-down, never replacing the main split.
5. **Goal priority:** primary goal sets volume/rep ranges; secondary only influences accessory choices (already in `WORKOUT_FEATURE.md` B8 — make sure the prompt text states it).
6. Keep: catalog-only exercise ids, no weekday names, contiguous `session_N`, safety/injury rules, recovery between consecutive sessions, time-based vs rep-based fields, no duplicate exercises in a session.
7. Add `recommendedDays` mention only as context; never override the user's `daysPerWeek`.

**Tests**
- Prompt includes the three-level table and no "حرفه‌ای".
- For `bro_split` with 3/4/5/6 days the matching template appears; other styles' templates do not.
- Two-discipline prompt contains both style labels and the combination rule.
- Time-budget table present; `daysPerWeek` and `sessionMinutes` interpolated.

**Checklist**
- [ ] System prompt rewritten
- [ ] Conditional split templates
- [ ] Tests green

**Commit message**
```
feat(workout): rewrite AI workout prompt with per-style split templates

Add volume/RPE rules for the advanced level, style- and day-count-specific
split templates, a deterministic session time budget and explicit handling
of two-discipline profiles. Remove the outdated 3-day bro split example.
```

---

## Phase B15 — AI client and validator hardening

**Files:** `src/infrastructure/ai/WorkoutPlanAiClient.js`, `aiConfig.js`, `extractJson.js` (if needed), `workoutPlanValidator.js`, `GenerateWeeklyWorkoutPlanUseCase.js`, tests in `tests/unit/infrastructure/workoutPlanAiClient.test.js` and `tests/unit/workout/workoutPlanValidator*.test.js`.

**Changes**
- `max_tokens`: make it configurable (`AI_WORKOUT_MAX_TOKENS`, default 12000, cap per provider limit). Detect `finish_reason === 'length'` and treat it as a truncated response.
- **One retry** (not more) when the response is invalid JSON, truncated, or fails schema validation with a retryable error; second failure keeps the existing 502 `ExternalServiceError` mapping. Quota is still consumed only after a valid plan (existing behavior must not change).
- Validator additions: main exercise count minimum by session length (at least 3 when `sessionMinutes >= 30`, still 2 otherwise); estimated duration from sets/rest/duration must not exceed `sessionMinutes * 1.15` (log, and clamp `durationMin` to the estimate rather than rejecting when only slightly over); reject sessions whose `focus` is empty.
- Keep: unknown exercise ids dropped, duplicate ids per session dropped, contiguous session ids.
- Do not log full prompts outside `NODE_ENV=development` (existing behavior).

**Tests**
- Truncated JSON / `finish_reason: length` triggers exactly one retry; two failures → `ExternalServiceError`.
- Valid second attempt succeeds and consumes quota once.
- Time-estimate and min-main-count cases; boundaries.

**Checklist**
- [ ] Configurable `max_tokens` + truncation detection
- [ ] Single retry with quota safety
- [ ] Validator additions + tests

**Commit message**
```
feat(workout): harden AI client and plan validator

Make max_tokens configurable, detect truncated completions and retry once
on invalid or truncated output. Validate main exercise count and estimated
session duration instead of trusting the AI-reported durationMin.
```

---

## Phase B16 — Catalog consistency audit, docs, Postman, final integration

**Goal:** make sure the data really matches the filter, then close out docs/tests.

**Audit (report findings before fixing)**
- `exerciseFilter.js` matches `exercise.disciplines` against the five canonical ids (`bodybuilding`, `fitness`, `corrective`, `cardio`, `flexibility`). The seed source file uses legacy tags (`strength_training`, `HIIT`, ...) but `normalizeExercise` maps them to canonical ids when seeding. Verify with audit query D that the real database really contains only canonical values (a database seeded before the mapping existed might not). If it does not, propose the fix (see "What to do with the audit results").
- Add a test that every discipline × level × location combination yields at least N main exercises (EmptyExercisePool must be the exception, not the norm).
- Check `Exercise.locations`, `equipment` values against `EQUIPMENT` ids.
- Check that no user-reachable combination (e.g. cardio + home + `none`) produces an empty pool.

**Docs / Postman**
- Update `WORKOUT_FEATURE.md` (levels, day ranges, `recommendedDays`), `docs/flutter-client-integration.md`, README endpoint docs, and Postman examples for the options response.
- Add a short "operations" note: deploy backend before the Flutter release; run the new migrations.

**Final verification**
- Run workout unit + integration tests, then full `npm test`; report any environment blockers (Redis/Postgres) instead of claiming success.

**Checklist**
- [ ] Audit report + any data fixes
- [ ] Docs + Postman updated
- [ ] Full test run reported

**Commit message**
```
docs(workout): document new level and day-range contract and audit catalog

Update workout docs and Postman for recommendedDays, the three-level model
and widened day ranges, and add a catalog coverage test for every
discipline, level and location combination.
```

---

## Database safety protocol (mandatory for B13 and B16)

All changes are executed by an AI agent, so the exercise data must be protected by procedure, not by trust. Rules:

1. **Backup first.** Before any write, take a full dump and keep the file: `pg_dump "$DATABASE_URL" -Fc -f backup_before_elite_$(date +%F).dump`. Additionally create a table-level safety copy (see step 3). Never run `prisma migrate reset`, `db push --force-reset`, `TRUNCATE`, or `DELETE` on `Exercise` / `WorkoutProfile` / `WorkoutPlan` without a `WHERE` clause.
2. **Run the read-only audit queries below first** and save their output in the task report. They must be run against the real database (staging copy first, then production).
3. **Safety copy tables** (cheap, instant rollback):
   ```sql
   CREATE TABLE "_bak_Exercise_levels"        AS SELECT id, key, levels, disciplines FROM "Exercise";
   CREATE TABLE "_bak_WorkoutProfile_level"   AS SELECT id, level FROM "WorkoutProfile";
   CREATE TABLE "_bak_WorkoutPlan_snapshot"   AS SELECT id, "profileSnapshot" FROM "WorkoutPlan";
   CREATE TABLE "_bak_AppMetadataItem_level"  AS SELECT * FROM "AppMetadataItem" WHERE type = 'difficulty_level';
   ```
   Drop these only after the release has been verified for at least a week.
4. **Single transaction + verification.** The migration SQL runs inside `BEGIN; ... COMMIT;`, and ends with the verification `SELECT`s below; if any returns a non-zero count, `ROLLBACK`.
5. **Never touch other columns.** The migration may only modify `Exercise.levels`, `WorkoutProfile.level`, `WorkoutPlan.profileSnapshot` (the `level` key only) and the `AppMetadataItem` row `(difficulty_level, elite)`. **Do not run any seed against production for this change** (see "Production commands" below for why): the SQL migration is the single mechanism that changes production data.
6. **Metadata version:** after deleting the `elite` metadata row, increment `AppMetadataVersion.version` (or go through `AppMetadataRepository`'s bump method) so apps re-fetch metadata.

### Read-only audit queries (run before any change)

```sql
-- A. How many exercises are affected by 'elite'?
SELECT count(*) FILTER (WHERE 'elite' = ANY(levels))                         AS has_elite,
       count(*) FILTER (WHERE levels = ARRAY['elite']::text[])               AS elite_only,
       count(*)                                                              AS total
FROM "Exercise";

-- B. List elite-only exercises (decide keep vs isActive=false)
SELECT key, name, category, "isActive" FROM "Exercise" WHERE levels = ARRAY['elite']::text[] ORDER BY key;

-- C. Distinct level values actually stored (expect beginner/intermediate/advanced/elite only)
SELECT l, count(*) FROM "Exercise", unnest(levels) AS l GROUP BY l ORDER BY l;

-- D. Distinct discipline values (expect the 5 canonical ids; legacy values = B16 finding)
SELECT d, count(*) FROM "Exercise", unnest(disciplines) AS d GROUP BY d ORDER BY count(*) DESC;

-- E. Exercises with an empty or null-ish levels/disciplines array
SELECT key FROM "Exercise" WHERE cardinality(levels) = 0 OR cardinality(disciplines) = 0;

-- F. Profiles / plans / metadata that mention elite
SELECT count(*) AS elite_profiles FROM "WorkoutProfile" WHERE level = 'elite';
SELECT count(*) AS elite_plans    FROM "WorkoutPlan"    WHERE "profileSnapshot"->>'level' = 'elite';
SELECT * FROM "AppMetadataItem" WHERE type = 'difficulty_level' ORDER BY "order";

-- G. Pool size per discipline x level (what the AI actually receives; main exercises only)
SELECT d AS discipline, lv AS level, count(*) AS exercises
FROM "Exercise", unnest(disciplines) AS d, unnest(levels) AS lv
WHERE "isActive" = true AND category NOT IN ('mobility','flexibility')
GROUP BY d, lv ORDER BY d, lv;

-- H. Equipment / location values outside the known ids
SELECT DISTINCT e FROM "Exercise", unnest(equipment) AS e ORDER BY e;
SELECT DISTINCT l FROM "Exercise", unnest(locations) AS l ORDER BY l;
```

If the real column or table names differ (Prisma maps model names verbatim unless `@@map` is used), check `prisma/schema.prisma` and adapt; do not guess.

### Migration SQL (inside `prisma/migrations/<timestamp>_remove_elite_level/migration.sql`)

```sql
BEGIN;

-- 1. Exercise.levels: elite -> advanced, de-duplicated, order preserved (beginner < intermediate < advanced)
UPDATE "Exercise"
SET levels = ARRAY(
  SELECT lv FROM (
    SELECT DISTINCT CASE WHEN l = 'elite' THEN 'advanced' ELSE l END AS lv
    FROM unnest(levels) AS l
  ) s
  ORDER BY CASE lv WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2 WHEN 'advanced' THEN 3 ELSE 4 END
)
WHERE 'elite' = ANY(levels);

-- 2. WorkoutProfile.level
UPDATE "WorkoutProfile" SET level = 'advanced' WHERE level = 'elite';

-- 3. WorkoutPlan snapshot (cast if the column is json, not jsonb)
UPDATE "WorkoutPlan"
SET "profileSnapshot" = jsonb_set("profileSnapshot"::jsonb, '{level}', '"advanced"')
WHERE "profileSnapshot"->>'level' = 'elite';

-- 4. Metadata row + version bump
DELETE FROM "AppMetadataItem" WHERE type = 'difficulty_level' AND key = 'elite';
UPDATE "AppMetadataVersion" SET version = version + 1;

-- 5. Verification: all must be 0, otherwise ROLLBACK instead of COMMIT
SELECT count(*) FROM "Exercise" WHERE 'elite' = ANY(levels)
UNION ALL SELECT count(*) FROM "WorkoutProfile" WHERE level = 'elite'
UNION ALL SELECT count(*) FROM "WorkoutPlan" WHERE "profileSnapshot"->>'level' = 'elite'
UNION ALL SELECT count(*) FROM "Exercise" WHERE cardinality(levels) = 0;

COMMIT;
```

Rollback path: restore from the `_bak_*` tables (`UPDATE "Exercise" e SET levels = b.levels FROM "_bak_Exercise_levels" b WHERE e.id = b.id;` and the equivalents) or from the dump. Note that Prisma runs each migration in its own transaction on PostgreSQL; keep the explicit verification as a separate pre-deploy check script rather than relying on `BEGIN/COMMIT` inside the file if Prisma rejects nested transaction statements. Test the whole flow on a restored copy of the production dump first.

### What to do with the audit results

- Query D: `prisma/seedExercises.js` already normalizes legacy disciplines (`DISCIPLINE_MAP`: `strength_training` -> `bodybuilding`+`fitness`, `HIIT`/`crossfit` -> `fitness`+`cardio`, `rehabilitation` -> `corrective`, ...) when seeding, and the panel only offers the five canonical ids, so production should already hold canonical values. Query D confirms it. If any legacy value appears anyway, do **not** rewrite blindly: report the affected keys and a proposed mapping (reuse `DISCIPLINE_MAP`), wait for approval, then ship it as a separate backed-up migration.
- Query G: any discipline x level cell with fewer than ~8 main exercises is a catalog gap to report (it will cause `EmptyExercisePool` or weak plans), not something to fix by editing data silently.

## Production commands (deployment runbook)

How production runs today (verified in the repo): the `Dockerfile` `CMD` and `npm start` both execute `npx prisma migrate deploy && node src/interfaces/http/server.js`. Therefore **every new folder under `prisma/migrations/` is applied automatically on the next deploy/restart of the container (Liara)**. No manual migration command is needed if the migration is in the release. Seeds are **not** run automatically.

### What is and is not needed on production for each phase

| Phase | Migration (`migrate deploy`) | Seed | Notes |
|-------|------------------------------|------|-------|
| B12 day ranges | No (config only) | No | Deploy only |
| B13 remove elite | **Yes** (`remove_elite_level`) | **No** | The SQL migration changes the data. Seeds are updated in the repo only for fresh/dev databases |
| B14 prompt | No | No | Deploy only |
| B15 AI client | No | No | Optional env `AI_WORKOUT_MAX_TOKENS` |
| B16 audit | No (read-only SQL) | No | A mapping migration only if the audit proves it necessary and the owner approves |

### Why NOT to run seeds on production

- `node prisma/seed.js` / `npx prisma db seed` runs `seedAdmin` + `seedMetadata` + `seedExercises`. `seedAdmin` creates the admin users `admin` and `09120000000` **with the default password** `ADMIN_DEFAULT_PASSWORD || 'admin123456'` if they do not exist, and forces `role: 'ADMIN'`. Never run it blindly on production.
- `seedMetadata` upserts every metadata item with `isActive: true` and overwrites `labelFa`, `labelEn`, `order`, `icon`. It would undo panel edits and re-activate disabled items.
- `seedExercises` (`prisma/seedExercises.js`): for rows with `isCustomized = true` it still overwrites `levels`, `disciplines`, `locations`, `contraindications`, `category`, `pattern`, muscles and `isActive`; for other rows it overwrites everything including `gifUrl` (set to `null` when the seed has no gif). Any panel edit (including edits made through `AdminExerciseService`, which sets `isCustomized = true`) of those fields would be lost, and GIFs applied by `scripts/applyExerciseGifs.js` could be wiped.
- Conclusion: for B13 the SQL migration is enough. Only run a seed on production if new exercises were added to the seed file on purpose, and then run **only** `seedExercises` after a backup (see below) and review the exercise diff afterwards.

### Step-by-step (production)

1. **Before deploy (read-only + backup)**
   ```bash
   # from a machine with access to the production DB (use the DATABASE_URL from Liara, never commit it)
   pg_dump "$DATABASE_URL" -Fc -f backup_before_elite_$(date +%F).dump
   psql "$DATABASE_URL" -f audit_queries.sql      # queries A-H above, save output
   ```
   Create the `_bak_*` tables (protocol step 3) in a separate run.
2. **Rehearse on a copy** (staging or local):
   ```bash
   createdb fitsho_rehearsal && pg_restore -d fitsho_rehearsal backup_before_elite_*.dump
   DATABASE_URL=postgresql://.../fitsho_rehearsal npx prisma migrate deploy
   DATABASE_URL=postgresql://.../fitsho_rehearsal psql -f audit_queries.sql   # elite counts must be 0
   ```
3. **Check migration state before deploying**
   ```bash
   npx prisma migrate status          # must show only the new migration as pending
   ```
4. **Deploy** the backend (Liara redeploy). The container start runs `npx prisma migrate deploy` and applies the new migration. Watch the deploy logs for `migrate deploy` errors; if it fails the app will not start (the old version keeps running on Liara until the new one is healthy).
5. **Post-deploy verification** (read-only): rerun queries A, C, F (elite counts 0), G (pool sizes unchanged or larger for `advanced`), then call `GET /api/v1/workout-profile/options` and confirm three levels and `recommendedDays` (after B12).
6. **If a migration fails midway on production**: do not edit the database by hand. Mark/resolve with `npx prisma migrate resolve --rolled-back <migration_name>` only after restoring from the `_bak_*` tables or the dump, fix the migration in the repo and redeploy.
7. **Only if new exercises were added to the seed on purpose**: run on a server shell/one-off container, after the backup: `node -e "import('./prisma/seedExercises.js').then(m=>m.seedExercises()).then(()=>process.exit(0))"` (this calls `seedExercises` only, never `seed.js`). Then run query C/D/G again.
8. **Admin panel and app:** release PA1 (panel) right after the backend migration, then the Flutter update. Metadata clients refetch automatically because `AppMetadataVersion` was incremented.

### Rules for the AI agent executing this

- Never run `prisma migrate reset`, `prisma db push`, `prisma db seed`, `node prisma/seed.js`, or any seed script against a database whose URL is not explicitly confirmed by the owner as the intended target. Print the target host/database name and ask for confirmation first.
- Do not store or print `DATABASE_URL` / passwords in files, commits or reports.
- Production commands in this section are documentation for the owner; the agent runs them only when explicitly asked and only after the dump is verified (`pg_restore -l backup.dump` lists objects).

## Guardrails

- Keep quotas, auth, DietProfile precondition, Persian text guard, ownership checks, catalog-only AI selection, no-AI swap and API envelope unchanged.
- Never add undocumented response aliases; the only new field is `styles[].recommendedDays`.
- No destructive DB commands; migrations are forward-only and idempotent.
