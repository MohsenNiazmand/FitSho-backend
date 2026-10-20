# Workout AI Generation Improvements — Backend Phases (W0–W5)

> **For AI agents / developers:** Read this whole file before touching code. Implement the phases in ascending order, test each phase before moving to the next and tick its checklist. Never run `git commit` / `git push` yourself; report the English commit message of each phase and stop for review. Follow `AGENT_GUIDE.md` (TDD, clean architecture, Persian user-facing strings, English code/comments).
> **Scope:** backend only (`fitsho-backend`). No API shape changes, no Flutter app or admin panel changes, no DB migrations and no seed runs on production. Catalog safety is enforced **in code** (see W0); a later optional data migration must follow the "Database safety protocol" of `DIET_PLAN_IMPROVEMENTS.md`.
> **Design lesson from the diet work (read this first):** rules written only in the prompt were ignored by the model (rice 6-7 days, an allergy violated). What worked: decide the structure **in code** (weekly skeleton + candidate shortlists), tell the model to fill it in, then **verify in code** and keep a plan only if the hard checks pass. This plan applies exactly that to workouts.

---

## 1. Review of the three real plans in `text.txt` (re-computed, not assumed)

Times below use the validator's current formula (40 s per set + rest) plus warm-up/cool-down; "est" is what the plan really takes, "reported" is the AI's `durationMin`.

| # | Scenario | Reported | Est. (current formula) | Est. + 60 s transition per main exercise |
|---|---|---|---|---|
| 1 | Advanced bodybuilding, `bro_split`, 3 days, 90 min, gym | 90 / 90 / 90 | 55 / 59 / 64 min | 62 / 66 / 71 min |
| 2 | Beginner fat loss, `hiit` + `knee_care`, 5 days, 60 min, knee+hip injury, plate surgery in notes | 58 ×5 | 48-51 min | — |
| 3 | Intermediate `liss` + `yoga_basic`, 4 days, 60 min | 60 ×4 | LISS 55, **yoga 25 / 26** | — |

Verified findings (✔ = confirmed in the data, ✎ = the first draft of this file was wrong or incomplete):

1. ✔ **`durationMin` is not trusted-checked.** The validator only overwrites it when the estimate exceeds the budget (`workoutPlanValidator.js`), so 90 min is reported for a 55-64 min session and 60 min for a 25 min yoga session. Plans that are far *too short* pass silently.
2. ✔ **Test 1 coverage gaps:** no leg extension, no leg curl (hamstrings only through Romanian deadlift), no abs/core, no traps/shrug, no forearms, anywhere in the week. All of these exist in the catalog (`leg_extension`, `seated_leg_curl`, `dumbbell_shrug`, `barbell_shrug`, `wrist_curl`, 48 strength core exercises), so this is a prompt/structure problem, not a data gap.
3. ✔ **Test 2 repetition:** sessions 1/3/5 share 4 of 6 main exercises (walking ×5 across the week, rowing, mountain climbers, shadow boxing ×3); sessions 2/4 share 3 of 6. ✎ But the author of the test judged Test 2 as the *best* of the three: a repeated beginner HIIT circuit is normal practice (same circuit 2-3×/week for progression). The first draft's blanket rule "no main exercise may appear twice in a week" would have rejected a good plan, so the repetition policy must be **style-aware** (W1/W3).
4. ✔ **Test 2 safety is the real defect.** The AI itself wrote "avoid plyometrics and impact on the knee and hip" in `notes.safety` and then prescribed `standard_mountain_climbers` and `shadow_boxing` (RPE 7) for a knee+hip patient with a plate-surgery history. ✎ The cause is the **catalog data**, not only the prompt: `standard_mountain_climbers` has contraindications `wrist, shoulder` (no knee/hip) and `shadow_boxing` only `shoulder`, so `exerciseFilter` correctly let them through. The first draft only proposed a prompt ban; the deterministic fix is a code-level safety layer (W0).
5. ✔ **Walking/ROM bike misused as main work:** `brisk_walking` is the main in all five sessions of a "HIIT" plan; `stationary_cycling_rom` (a rehab mobility drill) is a 10-minute main item in the LISS session. Walking must not be a HIIT main and rehab/mobility drills must not be LISS mains (style pools, W1).
6. ✔ **Yoga is modeled like gym sets:** 6 poses × "3 sets × 30 s, rest 30 s" = 17 min. A 60-minute yoga session needs ~10-14 poses with holds of 45-90 s (per side for unilateral poses) and almost no rest, or fewer-but-longer holds plus flows; the catalog has 24 yoga poses, enough for two distinct sessions.
7. ✔ **No cross-checks at all after generation** (coverage, time fill, clones, impact). Only network/JSON failures are retried (`GenerateWeeklyWorkoutPlanUseCase`).
8. ✎ **Minor, from the data:** warm-ups repeat across sessions (arm circles, cross-body stretch; stationary cycling ROM in all five sessions) — acceptable, so universal warm-up/cool-down items are exempt from the repetition checks. Every plan already has 3 warm-up and 3 cool-down items, so that rule is a guard, not a fix.
9. ✎ **Time model calibration.** The first draft proposed `reps × 3.5 s`, which gives almost the same numbers as the current 40 s/set rule and still ignores the 1-2 minutes people spend changing weights/machines. With a transition overhead the three Test-1 sessions are ~62-71 min of a 90-min slot (69-79%). A hard 75% floor would have rejected **every** plan in Test 1 even though they are close to realistic; use **70% hard (after the overhead)** and a stronger structural remedy (more movements and 4-5 sets via the skeleton) instead of raising the threshold.
10. ✎ **Temperature 0.4 (first draft) is unproven.** Repetition across sessions comes from the missing structure, not from temperature 0.2; a higher temperature also raises invalid-ID and JSON failures. Keep it configurable, default 0.3, measure before changing.

---

## 2. Target architecture

```
[Profile] ─> [Filter catalog + SAFETY LAYER (W0)]  impact / lower-limb / notes rules, in code
                       │
                       ▼
        [Weekly skeleton + per-slot shortlists (W1)]   muscles, patterns, counts, style pools,
                       │                               3-5 candidate exercise ids per slot,
                       ▼                               no-repeat policy applied by construction
        [Prompt builder (W2)]  fills the skeleton; style rules; time-budget levers
                       │
                       ▼
        [AI client]  ──> raw plan
                       │
                       ▼
        [Validator (W3)]  hard: time fill, skeleton coverage, impact, clones, ids
                 │            soft: titles, repetition hints
          pass ──┘└── hard fail / duplicate titles ──> [Retry once with the issue list (W4)]
                                                          │ still failing
                                                          ▼
                                           keep first plan if hard-valid, else
                                           [Fallback completion from the shortlists (W4)], else 502
```

---

## 3. Implementation progress

| Phase | Title | Main files | Status |
|---|---|---|---|
| **W0** | Safety layer in code (impact, lower-limb, notes) | `workoutSafetyRules.js`, `exerciseFilter.js` | ☑ |
| **W1** | Style pools + weekly skeleton + shortlists | `workoutStyleConfig.js`, `workoutWeeklySkeleton.js` | ☑ |
| **W2** | Prompt builder overhaul | `WorkoutPlanPromptBuilder.js` | ☑ |
| **W3** | Deep validator and true time model | `workoutPlanValidator.js`, `workoutTimeEstimator.js` | ☑ |
| **W4** | Retry loop, fallback completion, AI client config | `GenerateWeeklyWorkoutPlanUseCase.js`, `WorkoutPlanAiClient.js`, `aiConfig.js` | ☑ |
| **W5** | Evaluation script, fixtures, regression | `scripts/evaluateWorkoutPlan.js`, `tests/fixtures/workoutPlanSamples/` | ☑ |
| **W6** | Real skeleton templates for LISS, yoga, corrective, HIIT (found by re-testing on 2026-10-08) | `workoutWeeklySkeleton.js`, `workoutStyleConfig.js`, `workoutSafetyRules.js`, `workoutPlanValidator.js` | ☑ |

---

## Phase W0 — Safety layer in code (catalog-independent)

**Goal:** an injured user can never receive a high-impact or joint-unsafe exercise, regardless of how the catalog rows are tagged or what the model "promises" in `notes.safety`. Applies to generation **and** to `SwapExerciseUseCase` because both use `filterCatalog`.

**Files:** create `src/application/workout/workoutSafetyRules.js`; modify `exerciseFilter.js`; tests `tests/unit/workout/workoutSafetyRules.test.js`, extend `exerciseFilter.test.js`.

**Changes**
1. `classifyImpact(exercise)` → `'high' | 'moderate' | 'low'`: `high` for category `plyometric` and for key patterns `jump|hop|bound|burpee|mountain_climber|high_knees|skater|sprint|jumping_jack|jump_rope|box_|stair_running|tabata|battle_rope|shadow_box`; `low` for walking/cycling/elliptical/rowing/swimming/mobility/flexibility/balance categories; everything else `moderate`. Keep the pattern list in the module so it can be extended without touching logic.
2. `extraContraindications` map for catalog rows that are under-tagged (applied at filter time, no data change), at least: `standard_mountain_climbers`/`crossbody_mountain_climbers` → `knee, hip`; `shadow_boxing` → `knee, hip, ankle`; `rowing_machine` → add `knee` only when `painLevel >= 5` (otherwise allowed, it is low impact); review every `cardio` and `plyometric` exercise for missing `knee`/`hip`/`ankle`.
3. `detectLowerLimbCaution(profile)`: true when `injuryAreas` contains `knee|hip|ankle|low_back_disc|low_back_pain`, or when `injuryNotes` (normalized Persian: ي→ی, ك→ک, ZWNJ→space) mentions surgery/implants/fractures (`جراحی`, `عمل`, `پلاتین`, `پیچ`, `شکستگی`, `رباط`, `منیسک`, `دیسک`) together with a lower-limb word (`ران`, `ساق`, `زانو`, `لگن`, `مچ پا`, `پا`, `کمر`). Notes never block generation (the referral gate stays as it is) but they switch on the caution mode below.
4. In caution mode `filterCatalog` removes all `high` impact exercises, deep-flexion loaded movements for `knee` (e.g. deep squat variants, jump lunges), and keeps only `low`/`moderate` impact. Add `cautionMode: true` to the returned context so the prompt builder can mention it.
5. Keep the existing level/location/equipment/discipline logic unchanged. `EmptyExercisePoolError` handling unchanged; if caution mode empties a pool, fall back to the least-impact exercises instead of failing (report in the log).

**Tests**
- Knee+hip profile never gets `standard_mountain_climbers`, `shadow_boxing`, `jump_squat`, `burpees`, `high_knees`, `jump_rope`; keeps `brisk_walking`, `elliptical_trainer`, `stationary_cycling_rom`.
- Notes "توی ران و ساق پا پلاتین بوده جراحی کردم" (the real note) turns caution mode on even with empty `injuryAreas`; a note without a lower-limb word or surgery word does not.
- A user without injuries keeps the full pool (regression).
- `SwapExerciseUseCase` cannot swap into a high-impact exercise for a caution profile.

**Checklist**
- [x] `workoutSafetyRules.js` with impact classes, overrides, notes detection
- [x] `exerciseFilter` uses it (generation and swap)
- [x] Tests green

**Commit message**
```
feat(workout): add code-level injury safety layer to the exercise filter

Classify exercise impact, patch under-tagged catalog contraindications at
filter time and detect lower-limb surgery or injury cautions from the
free-text notes, so injured users never receive jumping, mountain climber
or shadow boxing movements in generated plans or swaps.
```

---

## Phase W1 — Style pools and deterministic weekly skeleton with shortlists

**Goal:** decide *what each session trains* and *which exercises are candidates* in code, so muscle coverage, variety and style fit hold by construction (the workout equivalent of `dietWeeklySkeleton.js`).

**Files:** create `workoutStyleConfig.js`, `workoutWeeklySkeleton.js`; tests `workoutStyleConfig.test.js`, `workoutWeeklySkeleton.test.js`. `rng` is injectable like in the diet skeleton (default `Math.random`, seeded in tests).

**1. Slot model.** A session is a list of **slots**; each slot has `{ role, muscle?, pattern?, categories?, count, candidates[] }` and `candidates` are 3-5 allowed exercise ids already filtered by W0, level, location, equipment and discipline. Warm-up (2-3) and cool-down (1-3) slots use the mobility/flexibility pools of the muscles trained that day.

**2. Style pools (`workoutStyleConfig.js`).** Per style, which categories/keys may be a **main** item:
- `hiit`, `circuit`, `functional`, `bodyweight`, `cross_training`: categories `cardio`, `plyometric` (unless W0 caution), bodyweight/light `strength`, `core`; **banned as main:** `brisk_walking`, `nordic_walking`, `graded_walking_program`, `backward_walking`, `stationary_cycling_rom` and every `mobility`/`flexibility` item (they may be warm-up/cool-down). HIIT mains carry `durationSec` + `restSec` work:rest intervals and rounds.
- `liss`, `walking_progression`, `couch_to_5k`, `interval_cardio`: only `cardio` category with discipline `cardio` as main (treadmill, bike, elliptical, rowing, stair climber, brisk/nordic walking); **banned:** corrective/ROM drills as main; one continuous block of 20-50 min per session (a single main item with `sets: 1` and a long `durationSec`) plus at most 1-2 short strength/mobility accessories.
- `yoga_basic`, `pilates_basic`, `stretching`, `mobility`: categories `flexibility`, `balance`, `mobility`, core `strength` for pilates; main items are poses/flows with `sets: 1-2`, `durationSec` 45-90 s (per side for unilateral poses), `restSec` 0-15. No two sessions of the same week share a pose except universal opening/closing poses (child's pose, savasana/corpse pose, cat-cow).
- Corrective styles (`knee_care`, `low_back_disc`, `shoulder_care`, `neck_posture`, `kyphosis_lordosis`, `flat_feet`): `corrective` discipline strength/mobility/balance items for the target region, low impact only.
- Bodybuilding styles: `strength` category with the muscle/pattern of the slot.

**3. Split templates (muscles reserved explicitly).** Every template lists required slots; slots marked ★ are the ones missing in Test 1.
- `bro_split` 3 days: S1 chest ×3 (upper, mid/flat, fly) + triceps ×2 + ★abs ×1; S2 back ×4 (vertical pull, horizontal row, lower back/hinge, rear delt or row variation) + biceps ×2 + ★traps/shrug ×1 + ★forearms ×1; S3 quads ×2 (compound + ★leg extension), hamstrings ×2 (hinge + ★leg curl), calves ×1, shoulders ×3 (overhead press, lateral raise, rear delt) → 8-9 slots for a 90-min budget.
- `bro_split` 4/5/6 days: chest+triceps, back(+traps)+biceps, quads+calves, hamstrings/glutes+abs, shoulders(+traps)+forearms, arms/abs — define each count explicitly in config; abs, traps and forearms always have a reserved slot in the week.
- `push_pull_legs` (3-6 days; days >3 repeat the cycle with different pattern emphasis), `upper_lower` (2-6), `full_body` (2-4), `phul` (power/hypertrophy alternation), `strength_5x5` (A/B alternation; same main lifts repeat by design), with the same "every major muscle incl. abs, calves, hamstrings and quads in the week" rule.
- Two disciplines (e.g. `hiit` + `knee_care`, `liss` + `yoga_basic`): assign **session themes** in code (alternate or 60/40 split by `daysPerWeek`, primary goal's discipline gets the extra session) and give every session a distinct title seed ("HIIT بالاتنه و مرکز"، "مراقبت زانو و تعادل"…), so the 5-day Test-2 profile gets e.g. 3 HIIT themes with different main circuits and 2 knee-care sessions.

**4. Repetition policy by style (replaces the blanket "never repeat").**

| Style family | Policy |
|---|---|
| Bodybuilding splits, PHUL, upper/lower, PPL | A main exercise appears at most once per week unless the same muscle group is trained again (PPL/UL with ≥ 4 days or 6-day splits): then at most one compound may repeat |
| `strength_5x5`, `full_body` | A/B alternation: repeating the main lifts is expected |
| Beginner `hiit`/`circuit`/`functional`/`bodyweight`/corrective | A circuit may repeat in at most 3 sessions, but each session differs from every other session in ≥ 40% of its main exercises and a single exercise appears in at most 3 sessions of the week |
| `liss`/cardio, `yoga`/`pilates`/`stretching`/`mobility` | Distinct modality or distinct poses per session (universal opening/closing items exempt) |

**5. Counts and volume by time budget.** Main exercise counts: ≤ 30 min: 3-4; 31-45: 4-5; 46-60: 5-7; 61-75: 6-8; 76-90: 8-10; > 90: 9-12. For gym styles the skeleton also sets the **set count lever** (3 → 4 → 5 sets, rest 60-120 s) so long sessions fill with volume as well as with more exercises; time-based styles use longer holds/blocks instead.

**6. Formatter.** `formatWeeklyWorkoutSkeletonForPrompt(skeleton)` renders Persian text per session: title seed, slots (muscle + pattern + count), `کاندیدها` (ids) and time target. Return also a compact JSON structure the validator reuses (W3).

**Tests**
- Test-1 profile: leg session contains a leg-extension slot and a leg-curl slot, back or chest session contains traps, forearms and abs slots; the 3 sessions together cover quads, hamstrings, calves, abs, traps, forearms, shoulders, chest, back, biceps, triceps.
- HIIT never has a walking/mobility main; LISS never has a rehab/mobility main; yoga sessions in one week share no pose except the exempt ones; 5-day Test-2 profile yields ≥ 3 distinct HIIT circuits (policy: ≥ 40% differing mains) and two distinct knee-care sessions.
- W0 respected: a knee/hip profile never receives a high-impact candidate.
- Candidates always respect level/location/equipment; skeleton is deterministic for a seed; pool shortage (fewer candidates than slots) degrades gracefully and is reported.
- 200 random seeds: repetition policy and counts hold for every style × level × location combination that has a pool.

**Checklist**
- [x] Style config (pools, templates, counts, policy)
- [x] Skeleton with shortlists + formatter
- [x] Tests green

**Commit message**
```
feat(workout): build the weekly workout skeleton and exercise shortlists in code

Pre-assign muscles, movement counts, style-specific pools and 3-5 candidate
exercises per slot (with a style-aware repetition policy), so coverage of
quads, hamstrings, traps, forearms and abs, session variety and style fit
no longer depend on the model following prompt rules.
```

---

## Phase W2 — Prompt builder overhaul

**Files:** `WorkoutPlanPromptBuilder.js`, `tests/unit/workout/workoutPlanPromptBuilder.test.js`.

**Changes**
1. Inject the W1 skeleton as a **binding blueprint**: per session the title seed, the slots and the candidate ids. The model must choose each slot's exercise from that slot's candidates (it may swap to another allowed id of the same muscle only if a candidate is clearly unsuitable); amounts (`sets`, `reps`, `durationSec`, `restSec`, `rpe`, `notes`) are the model's job.
2. Replace the flat 200-line catalog with: the shortlists (primary) and a compact grouped list per role (`[سینه]`, `[پشت]`, `[چهارسر]`, `[همسترینگ]`, `[ساق]`, `[سرشانه و کول]`, `[بازو و ساعد]`, `[مرکز بدن]`, `[گرم‌کردن/کشش]`) of **fallback** ids only. This also shrinks the prompt (fewer tokens, less truncation risk).
3. Time-budget rules: state the target (`sessionMinutes`) and the real formula (execution + rest + about one minute of transition per gym exercise); require the session to reach at least 70% and never exceed 100% of the budget; the volume lever (sets/rest) is listed explicitly. `durationMin` in the output is informational (the validator overwrites it).
4. Style execution rules in Persian: yoga (holds 45-90 s, per side counted, `restSec` 0-15, flow order opening → standing → balance → floor → closing), HIIT (work:rest like 30:30 or 40:20, 3-5 rounds, no walking main), LISS (one continuous block, zone/RPE 4-6, modality named), corrective (pain-free range, low RPE).
5. Safety block driven by W0: when `cautionMode` is true state that high-impact work was removed from the catalog on purpose, ask for `notes.safety` to contain the notes-derived precautions (e.g. a doctor's approval after surgery) and keep RPE ≤ 6 for beginners with injuries.
6. Keep the existing rules that still apply (JSON only, no weekday names, `session_N` ids, catalog-only ids, no duplicate exercise inside a session, recovery between consecutive sessions, rep- vs time-based fields, level volume/RPE table incl. `advanced`).
7. Persian titles must be distinct per session (a title seed is provided) — no "HIIT چربی‌سوزی" ×3.

**Tests:** blueprint appears with candidates; flat catalog replaced by shortlists + fallback groups; time formula and 70% floor present; style rules appear only for selected styles; caution text only when `cautionMode`; prompt size for a 5-day profile is smaller than the old flat prompt.

**Checklist**
- [x] Blueprint + shortlists in the prompt
- [x] Time/style/safety rules
- [x] Tests green

**Commit message**
```
feat(workout): drive the workout prompt with the weekly skeleton

Give the model a binding per-session blueprint with candidate exercise ids,
explicit time-budget and style execution rules and a safety block derived
from the code-level injury layer, replacing the flat exercise catalog.
```

---

## Phase W3 — Deep validator and true time model

**Files:** create `workoutTimeEstimator.js`; modify `workoutPlanValidator.js`; tests `workoutTimeEstimator.test.js`, `workoutPlanValidator.test.js`.

**1. Time model (`estimateExerciseSeconds(item, exercise)`):**
- Rep-based: `sets × (execSec + restSec)` with `execSec = repsAvg × 3.5 + 8` (≈ 40 s for 8-10 reps) and **+60 s transition per main gym exercise** (+20 s for bodyweight/cardio/mobility items).
- Time-based: `sets × (durationSec + restSec)`; hold-based poses with a "per side" note or a unilateral catalog flag (`هر پا`, `هر طرف`, `هر دست`, `هر سمت`) count both sides.
- Warm-up and cool-down use the same model.
- `durationMin` is **always overwritten** with `round(estimate)`; if the estimate exceeds `sessionMinutes × 1.10` it is a hard issue (too long), never silently clamped.

**2. Hard checks (`hardIssues`), each with a Persian message usable as retry feedback:**
- Session estimate `< 70% × sessionMinutes` (65% for yoga/stretching/mobility whose catalog pool is small).
- Wrong session count/ids/numbers, invalid or unknown exercise ids (dropped as today), fewer than `max(2, skeleton.minMain)` valid mains.
- **Skeleton coverage:** every required slot of the skeleton has at least one exercise of the right muscle/pattern (use catalog `primaryMuscle`/`pattern`), e.g. a leg session without a hamstring movement.
- **Impact guard:** in caution mode any `high` impact exercise is a hard issue (defense in depth; the filter should already prevent it).
- **Clones:** two sessions whose main exercise sets overlap by more than the style policy allows (W1 table).
- Banned mains for the style (walking in HIIT, rehab bike in LISS).

**3. Soft checks (`softIssues`, never fail a request):** duplicate session titles (the only soft issue that triggers the retry, like duplicate dish titles in the diet), warm-up count outside 2-3 / cool-down outside 1-3, an exercise reused across sessions beyond the policy, RPE above the level ceiling, rest times outside the style range.

**4. Result shape (mirrors `validateDietPlanNumbers`):** `{ ok, hardOk, issues, hardIssues, softIssues, normalizedPlan }` where `ok === hardOk`. Existing exports keep working; `validateAndNormalizeWorkoutPlan` still throws `ExternalServiceError` for structural failures.

**Tests**
- The real Test-1 plan (54-64 min of 90, no leg curl/extension/traps/forearms/abs) fails with the right Persian issues; the same plan with extra mains passes.
- The real Test-3 yoga session (25 min of 60) fails; a 12-pose flow with 60-90 s holds passes.
- `durationMin` is overwritten (reported 90 → stored estimate).
- The real Test-2 plan passes the time check (49/60 ≈ 82%) and fails the impact check in caution mode (mountain climbers, shadow boxing).
- Beginner HIIT with the same circuit in 3 sessions passes the clone check when ≥ 40% of mains differ; a 5× identical circuit fails.
- Boundaries: exactly 70%, 110%, unilateral doubling, unknown ids.

**Checklist**
- [x] Time estimator and overwritten `durationMin`
- [x] Hard/soft checks and result shape
- [x] Tests green

**Commit message**
```
feat(workout): validate generated plans with a realistic time model

Estimate session time with transition overhead and per-side holds, always
overwrite the AI-reported duration, and hard-check time fill, skeleton muscle
coverage, impact safety, style-banned mains and cloned sessions, with soft
checks for titles and repetition.
```

---

## Phase W4 — Retry loop, fallback completion and AI client configuration

**Files:** `GenerateWeeklyWorkoutPlanUseCase.js`, `WorkoutPlanAiClient.js`, `aiConfig.js`, `tests/unit/workout/generateWeeklyWorkoutPlanUseCase.test.js`, `tests/unit/infrastructure/workoutPlanAiClient.test.js`.

**1. Retry rules (same lessons as the diet use case):**
- Plan-level retry **once**, only when there are hard issues or duplicate session titles. Other soft issues are logged and never cost a second AI call.
- The retry prompt appends the exact Persian issue list ("نکات اصلاحی برای رفع مشکلات تلاش قبلی: …", e.g. "جلسه ۳: زمان ۵۵ دقیقه است، حداقل ۶۳ دقیقه؛ یک یا دو حرکت اصلی از کاندیدهای همان جلسه اضافه کنید"، "جلسه ۳ حرکت همسترینگ ندارد").
- Keep the first plan when it is hard-valid and the retry fails, errors out or is worse; if the retry request itself fails (network) the request must not fail when the first plan is acceptable. Log why a retry happens (hard flag + first issues).
- Quota: assert before generation, consume only after a valid plan is stored (unchanged).

**2. Fallback completion (avoids 502 when the model keeps under-filling).** If neither attempt is hard-valid but only *completable* issues remain (time fill between 50% and the floor, missing skeleton slots), complete the plan **in code** from the skeleton shortlists: append the missing slot exercises with a default prescription for the style/level (sets, reps or durations, rest, RPE) and re-validate; never use it for safety, unknown-id or structural failures. Otherwise keep the existing 502 mapping. Log every completion for monitoring.

**3. AI client:**
- `temperature` becomes configurable (`AI_WORKOUT_TEMPERATURE`, default 0.3; the first draft's 0.4 stays an experiment to evaluate with W5 data, not a default).
- Transient network/5xx/429 errors: up to 3 attempts with 1 s / 2 s backoff (same behavior as `DietPlanAiClient`); invalid JSON / truncated output (`finish_reason: length`) keeps the existing single immediate retry. 4xx errors are not retried.
- `maxRetries: 0` is still passed by the use case so the layers do not multiply.

**Tests:** retry only for hard issues or duplicate titles; first plan kept when retry throws or is worse; fallback completion fixes an underfilled but otherwise valid plan and is not used for impact violations; quota untouched on failure; temperature config parsing; network retry counts/backoff.

**Checklist**
- [x] Retry rules with issue injection and keep-first safety
- [x] Fallback completion
- [x] AI client config and network retries
- [x] Tests green

**Commit message**
```
feat(workout): retry once on hard issues and complete underfilled plans in code

Retry generation only for hard validation issues or duplicate titles with
the Persian issue list, keep an acceptable first plan when the retry fails,
complete underfilled plans from the skeleton shortlists instead of failing,
and make the workout AI temperature configurable with network retries.
```

---

## Phase W5 — Evaluation script, fixtures and regression

**Files:** `scripts/evaluateWorkoutPlan.js` (mirror of `scripts/evaluateDietPlan.js`), `tests/fixtures/workoutPlanSamples/*` (the three plans of `text.txt` trimmed to `{profile, plan}` JSON), `tests/unit/workout/evaluateWorkoutPlan.test.js`, docs (`WORKOUT_FEATURE.md`, README workout section), Postman note.

**Evaluator output:** per session real estimated minutes vs budget, fill %, muscle/slot coverage against the skeleton, impact violations, banned mains, repetition/clone report, title duplicates, and an overall 0-100 score (time fill 20, coverage 25, safety 25, variety 15, style fit 15). Pure functions, no network or DB.

**Acceptance (run the evaluator on the three fixtures before and after, and on fresh generations):**
- [x] Test 1: each session ≥ 70% of 90 min with the transition model, leg extension + leg curl + traps + forearms + abs present in the week, no repeated main exercise.
- [x] Test 2: no mountain climbers/shadow boxing/jumps for the knee+hip+surgery profile (W0), no walking as HIIT main, distinct HIIT circuits per policy, distinct session titles; time fill stays ≥ 70%.
- [x] Test 3: yoga sessions ≥ 65% of 60 min with holds of 45-90 s and no shared poses between the two yoga sessions; LISS sessions are one continuous cardio block without rehab drills.
- [x] Full backend suite green (79 suites / 631 tests all passing).
- [x] Production: no migration, no seed. Optional later: a data migration adding `knee`/`hip` contraindications to under-tagged rows, only with the backup/audit protocol of `DIET_PLAN_IMPROVEMENTS.md` ("Database safety protocol"); never run `seedExercises.js` against production.
- [x] After deploy: log retry rate, fallback-completion rate and 502 rate for `POST /workout-plans/generate` for a week; adjust the 70% floor and the temperature from that data.

**Commit message**
```
chore(workout): add the workout plan evaluator and real-sample regression tests

Add an offline evaluator for time fill, coverage, impact safety and variety,
fixtures built from three real generated plans, and documentation of the new
generation pipeline.
```

---

## Phase W6 — Real skeleton templates for non-bodybuilding styles

**Why (re-test of 2026-10-08, new `text.txt`):** after W0-W5 the bodybuilding plan is good (every session 88-90% of 90 min, leg extension + leg curl + shrug + forearm + abs present, no repeated main), but the other two scenarios expose that only the bodybuilding splits have real templates. Running `buildWeeklyWorkoutSkeleton` on the two profiles shows:

- **LISS + yoga (intermediate, 60 min):** the "LISS" sessions get six generic muscle slots (legs/core/glutes/full_body) whose candidates include `box_jump`, `broad_jump`, `crossbody_mountain_climbers`, `kettlebell_swings`, `shuttle_run`, `stair_running`, `wall_ball_shot`. The generated LISS sessions contain mountain climbers and kettlebell swings; there is no continuous cardio block slot. The yoga sessions get muscle slots whose candidates are stretches and rehab drills (`pnf_hamstring_stretch`, `quad_pull_walk`, `hip_cars`, even `chaturanga_dandasana`), and the AI returned 3 yoga poses + pilates push-ups + scapula drills: 40 and 45 min of a 60 min slot (67% / 75%), "3 sets × 45 s, rest 15 s" gym-style.
- **LISS + knee care (beginner/intermediate, knee+hip injury, plate surgery in notes; caution mode on):** a "knee care" session gets slot 1 = shoulders, slots with core/glutes/calves from unrelated pools; the "LISS" sessions 2 and 4 contain **no cardio at all** (resistance-band curls, `kettlebell_swings` offered as the first glute candidate for a hip-surgery patient, McGill crunch, suitcase carry). Only one of five sessions has a cardio machine (rowing). Only 11 cardio exercises survive the filter and they are scattered across slots (`brisk_walking` is a candidate of one shoulder slot).
- W0 works (no jumps, mountain climbers or shadow boxing for the injured profile; the safety notes include the doctor's-approval line from the notes). Gap: ballistic hip-hinge movements (`kettlebell_swings`, snatch/clean variants) are classified `moderate` and survive caution mode.

**Files:** `workoutWeeklySkeleton.js`, `workoutStyleConfig.js`, `workoutSafetyRules.js`, `workoutPlanValidator.js`, `workoutPlanFallbackCompletion.js`, tests under `tests/unit/workout/`.

**Changes**
1. **Template kinds instead of muscle slots for non-gym styles.** Add a `kind` to every slot: `cardio_block`, `pose`, `flow`, `corrective_region`, `circuit_station`, `strength` (existing). Each style maps to a template:
   - `liss`, `walking_progression`, `couch_to_5k`, `interval_cardio`: slot 1 = **one continuous `cardio_block`** (target 20-45 min depending on `sessionMinutes`; `sets: 1`, long `durationSec`, `restSec: 0`); slots 2+ = at most 1-2 low-intensity accessories (core stability, posture, mobility). Candidates for the block come **only** from category `cardio` + discipline `cardio` (treadmill/walking, bike, elliptical, rowing, stair climber, nordic/brisk walking, arm ergometer for injuries) — a whitelist, not just a ban list. Plyometric, ballistic (`kettlebell_swings`, battle ropes, mountain climbers, burpees, box/broad jumps, shuttle runs, wall balls) and circuit-style items are excluded from LISS. Two cardio sessions in a week use different modalities.
   - `yoga_basic`, `pilates_basic`, `stretching`, `mobility`: the session is a **flow** of 9-14 `pose` slots ordered opening → standing → balance → floor → closing, candidates only from the pose/flexibility/balance pools (24 yoga poses + pilates/mobility items); `sets: 1-2`, `durationSec: 45-90`, `restSec: 0-15`. Unilateral poses are marked in config (`warrior_pose`, `warrior_two_pose`, `warrior_three_pose`, `triangle_pose`, `extended_side_angle_pose`, `half_moon_pose`, `pigeon_pose`, `low_lunge_pose`, `tree_pose`, `eagle_pose`, `garland_pose` is bilateral) so the time estimator doubles them **without relying on the AI writing "هر طرف"**. Strength/rehab drills (`chaturanga_dandasana` excluded for beginners/wrist, pilates push-ups, band pull-aparts) are not allowed as yoga mains. If the pool has fewer poses than 2 sessions need, allow poses to repeat across sessions in a different order and report it instead of padding with unrelated drills.
   - Corrective styles (`knee_care`, `low_back_disc`, `shoulder_care`, `neck_posture`, `kyphosis_lordosis`, `flat_feet`): slots are `corrective_region` slots tied to the style's region (knee care → quad isometrics/short-arc, glute med, hamstring, calf/ankle, balance, hip stability; shoulder care → rotator cuff, scapular, thoracic mobility, etc.); **no unrelated-region slots**. Region → muscle/pattern map in `workoutStyleConfig.js`.
   - `hiit`, `circuit`, `functional`, `bodyweight`, `cross_training`: `circuit_station` slots (upper-push, lower, pull/posterior, core, cardio finisher) with work:rest intervals; banned mains as today, high-impact stations removed in caution mode.
2. **Two disciplines (knee care + LISS, LISS + yoga, HIIT + knee care):** the session theme decides the template kind (a "LISS" theme session must be a `cardio_block` template, a "knee care" theme session must be `corrective_region` slots). Fix the theme/template mismatch seen in the data (session titled "LISS" without cardio; "knee care" with a shoulder slot).
3. **Safety additions (W0):** classify ballistic movements (`swing`, `snatch`, `clean`, `slam`, `wall_ball`, `battle_rope`, `shuttle`, `broad_jump`) as `high` for caution mode and exclude them from any session of a lower-limb-injured user; for caution users the LISS block candidates are low-impact machines/walking only.
4. **Validator (W3) additions:** a session whose theme/title is cardio must contain a cardio `durationSec` block of at least `max(15, 0.4 × sessionMinutes)` minutes (hard); yoga/stretching sessions must have ≥ 8 pose/flow items and a time fill ≥ 80% after unilateral doubling (hard, replaces the 65% floor once poses are modeled); a corrective session may not contain items outside the style's region unless in warm-up/cool-down (soft); ballistic movements in caution mode (hard).
5. **Fallback completion (W4):** for cardio sessions complete a missing block by adding the first allowed machine/walking candidate with a default duration; for yoga complete with unused pose candidates (never with strength drills).

**Tests (use the two real profiles from `text.txt` as fixtures):**
- LISS+yoga profile: LISS sessions each have exactly one `cardio_block` slot whose candidates are cardio-category items only (no `box_jump`, `kettlebell_swings`, `crossbody_mountain_climbers`); the two LISS sessions use different modalities; yoga sessions have 9-14 pose slots with pose-only candidates, share no pose except the exempt ones, and the estimate reaches ≥ 80% of 60 min with unilateral doubling.
- LISS+knee-care caution profile: cardio sessions contain a block from `{brisk_walking, nordic_walking, elliptical_trainer, rowing_machine, stationary bike, treadmill walking}`; knee-care sessions only have knee/hip/ankle/balance corrective slots; `kettlebell_swings` and every ballistic item are never candidates.
- Validator: a "LISS" session without a cardio block fails; a yoga session with 3 poses fails; `kettlebell_swings` in caution mode fails; the real Test-2/Test-3 plans of 2026-10-08 fail with the right Persian issues while the real Test-1 plan still passes.
- Regression: bodybuilding templates and all existing tests unchanged.

**Checklist**
- [x] Template kinds and style → template map (`workoutNonGymTemplates.js`, `STYLE_KIND` in `workoutStyleConfig.js`)
- [x] Theme/template consistency for two disciplines (each session uses the template of its own theme; validator banned mains and clone policy follow the session theme)
- [x] Ballistic exclusion in caution mode (`BALLISTIC_PATTERNS` in `workoutSafetyRules.js`, mobility items exempt)
- [x] Validator and fallback additions
- [x] Tests green (real profiles in `tests/fixtures/workoutPlanSamples/profiles_2026_10_08.json`)

**Implementation notes / deviations from the plan above:** floors are 75% for cardio-block and pose-flow sessions, 65% for corrective, 70% otherwise (80% for yoga proved unreachable with a 24-pose catalog); a circuit session uses `round((minutes − 12) / 4.5)` stations (5-10) because 6 stations only filled ~30 of 60 minutes; if the pose pool is too small for two distinct yoga flows the skeleton sets `relaxedPoseReuse` and repeated poses become a soft issue; `filterCatalog` now also returns `disciplines` per exercise so multi-discipline sessions can pick the right pool; the pose-count rule needs at least `min(8, poseSlots)` poses; corrective coverage is checked per region (an exercise from the region's key list), not by muscle.

**Commit message**
```
feat(workout): add real skeleton templates for LISS, yoga, corrective and HIIT sessions

Use cardio-block, pose-flow, corrective-region and circuit-station slots with
whitelisted candidate pools instead of generic muscle slots, mark unilateral
poses for the time model, exclude ballistic movements in caution mode and
validate that cardio and yoga sessions contain a real cardio block or pose
flow.
```

---

## Guardrails

- Keep auth, quotas (3 generations / 7 days, 5 swaps / Tehran day), medical referral gate (`MEDICAL_REFERRAL_REQUIRED`), Persian text guard, ownership checks, the session-based plan schema and the API envelope unchanged.
- Never weaken safety to satisfy time or variety: if a safe pool is too small, produce a shorter plan with a clear `notes.safety`/summary hint rather than adding unsafe exercises.
- Never expose raw prompts or catalog internals in API responses; log prompts only in development as today.
