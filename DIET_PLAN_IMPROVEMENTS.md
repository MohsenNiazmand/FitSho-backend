# Diet Plan Improvements — Backend Phases (D1–D6)

> **For AI agents / developers:** Read this whole file before touching code. Implement the phases in ascending order, test each phase before moving to the next and tick its checklist. Never run `git commit` / `git push` yourself; report the English commit message of each phase and stop for review. Follow `AGENT_GUIDE.md` (TDD, clean architecture, Persian user-facing strings, English code/comments). **No API shape changes, no Flutter/panel changes, no DB migrations and no seeds are needed for any phase.**

## Background — sample-data review

Three real generated weekly plans (see `../حالا میخوام وارد دیتاها.txt`) were analysed (sums computed per day from the JSON):

| Finding | Evidence |
|---|---|
| Plan total below the target | User 3 (52 y, 95 kg, weight loss): target 1534 kcal, every day 1250 (−18%), below the 1500 kcal male floor used by `UpdateDietProfileUseCase._calculateCalorieTarget` |
| Meal calories are budget-fitted, not derived from macros/ingredients | User 1: every day exactly 2317; lunch always 750, dinner always 747 (remainder). Dinner 747 kcal stated vs 635 from its own macros (4P+4C+9F); daily macro-derived totals are 90–140 kcal below the stated total |
| Unbalanced slots | User 2: dinner 281–401 kcal while lunch is ~700 and the ingredients (150 g salmon + 150 g potato + vegetables + oil) are clearly more than 311 kcal |
| Ambiguous units | "برنج قهوه‌ای 200 گرم" (raw or cooked?) in one plan, "برنج پخته" in another; 3× calorie difference |
| Low protein for the goal | User 1 (fitness + bodybuilding, overweight): 1.17–1.34 g/kg; `fitness`/`maintenance` goals had no protein rule |
| Repetition | Brown rice at lunch all 7 days; sangak bread at breakfast and dinner on the same day; chelo-kebab served with brown rice |

Root cause: the backend validates only structure (`DietPlanAiClient._isValidPlan`: 7 days, slots, fields) and does not verify numbers, so the prompt instruction "total must equal the target" is not enforced. The daily calorie target itself is computed correctly (Mifflin-St Jeor × activity ± goal).

## Phase P0 — Prompt rewrite ☑ (already done)

`src/application/dietPlan/DietPlanPromptBuilder.js` now:
- computes per-slot calorie shares (breakfast 25 / morning snack 10 / lunch 30 / afternoon snack 10 / dinner 25, re-normalized for enabled slots, summing exactly to the target) and puts them in the user prompt;
- computes a daily protein range per goal (g/kg: weight_loss 1.6–2.0, muscle_gain 1.8–2.2, weight_gain 1.4–1.8, fitness 1.6–2.0 active / 1.2–1.6 inactive, maintenance 1.4–1.8 active / 1.2–1.5 inactive), using an adjusted body weight for BMI ≥ 30 and capping protein at 35% of calories;
- requires calories = 4P + 4C + 9F derived from real ingredient amounts, daily total within ±3% of the target (never below 97%);
- requires cooked weights for rice/pasta/legumes/meat/fish, weekly variety limits (staple at most 3 days, no repeated dish titles, bread at most once a day, chelo dishes with white/Iranian rice);
- adds a safety rule and a "cautious approach" line for age ≥ 50, BMI ≥ 35 or a target within 100 kcal of the floor.
Tests: `tests/unit/dietPlan/dietPlanPromptBuilder.test.js`.

**Commit message**
```
feat(diet): improve weekly diet prompt with slot calories and protein targets

Add per-slot calorie shares, goal-based protein ranges, cooked-weight units,
weekly variety limits and a safety rule for older or high-BMI users. Require
meal calories to be derived from macros instead of fitted to the target.
```

## Progress

| Phase | Title | Status |
|-------|-------|--------|
| P0 | Prompt rewrite | ☑ |
| D1 | Server-side plan validation + single retry | ☑ |
| D2 | Derive meal calories from macros; scaling fallback | ☑ |
| D3 | Consume diet generation quota only after a valid plan | ☑ |
| D4 | Variety and unit checks (soft validation) | ☑ |
| D5 | Meal swap consistency | ☑ |
| D6 | Evaluation script, docs and final integration | ☑ |

---

## Phase D1 — Server-side plan validation and one retry

**Files:** `src/infrastructure/ai/DietPlanAiClient.js` (`_isValidPlan`), a new `src/application/dietPlan/dietPlanValidator.js`, `GenerateWeeklyDietPlanUseCase.js`, `tests/unit/infrastructure/dietPlanAiClient.test.js`, new `tests/unit/dietPlan/dietPlanValidator.test.js`.

**Changes**
- New pure function `validateDietPlanNumbers({ plan, profile })` returning `{ ok, issues[] }`:
  - each day's sum of meal `calories` within **±5%** of `profile.dailyCalorieTarget` and **never below the safety floor** (`male 1500`, `female 1200`; extract the floor into a shared constant used by `UpdateDietProfileUseCase` too, do not duplicate the numbers);
  - per-day protein inside the profile's protein range (reuse the range calculation from `DietPlanPromptBuilder`; move it into a shared module such as `dietNutritionTargets.js` so prompt and validator use the same numbers; ±10% tolerance);
  - no negative or zero meal calories/macros; per-meal `4P+4C+9F` within ±15% of `calories` (after D2 this is auto-corrected, so this check is only for pre-D2 behavior).
- `GenerateWeeklyDietPlanUseCase`: after generation call the validator. On failure retry the AI **once**, passing the issue list as an extra user-prompt paragraph ("previous attempt problems: ..."). If the second attempt still fails the number checks, fall back to D2 scaling; if scaling cannot fix it, throw the existing `ExternalServiceError` mapping (502).
- Do not retry for non-retryable errors (missing API key).
- Keep the prompt/AI client interface backward compatible (`generate({ system, user })`).

**Tests**
- Day totals −18% (the real sample) → issue; +4% → ok; below floor → issue regardless of tolerance.
- Protein below range → issue.
- Use case: first response invalid, second valid → saved once; both invalid → scaling path / 502; AI client called at most twice.

**Checklist**
- [x] Shared constants/targets module (floor + protein range)
- [x] Validator + retry in use case
- [x] Tests green

**Commit message**
```
feat(diet): validate generated plan numbers and retry once

Verify per-day calories against the target and the safety floor and check
daily protein against the goal range. Retry the AI once with the list of
issues before failing, instead of storing plans that miss the target.
```

---

## Phase D2 — Derive meal calories from macros; scaling fallback

**Files:** `dietPlanValidator.js` (or a new `dietPlanNormalizer.js`), `DietPlanAiClient._normalizeDay`, tests.

**Changes**
- After parsing, **recompute `calories = round(4*proteinG + 4*carbsG + 9*fatG)` for every meal**. The AI's own `calories` number is discarded (log the deviation at debug level for D6 metrics).
- Daily total after recomputation is then compared with the target (D1 rule). If it is within ±5% but not exact, leave it; if it is off by more, apply a **proportional scaling fallback** on the day: multiply ingredient `amount` values and macros of that day's meals by `target / dailyTotal`, clamped to a factor of 0.75–1.3, recompute calories, and round amounts sensibly (grams to nearest 5, "عدد" to nearest 0.5 or 1). Never scale below the safety floor; never scale spices/units that must stay small (`قاشق`, `لیوان` stay unchanged).
- If the factor needed is outside 0.75–1.3, treat as failure (retry/502 per D1).
- Preserve titles, descriptions and ingredient names/units untouched.

**Tests**
- Dinner stated 747 with macros summing to 635 → stored 635.
- Day at −18% needing factor 1.22 is scaled; −35% (factor > 1.3) is rejected.
- Amount rounding and unit exceptions; idempotence (normalizing twice changes nothing).

**Checklist**
- [x] Macro-derived calories
- [x] Scaling fallback with clamps and unit rules
- [x] Tests green

**Commit message**
```
feat(diet): derive meal calories from macros and scale off-target days

Replace AI-reported meal calories with the value computed from protein,
carbohydrate and fat, and proportionally scale ingredient amounts when a
day misses the calorie target within safe limits.
```

---

## Phase D3 — Consume the weekly generation quota only after a valid plan

**Problem (verified in code):** `GenerateWeeklyDietPlanUseCase.execute` calls `rateLimitService.checkAndTrackFullGeneration` **before** the AI call, so every failed or invalid generation still costs the user one of their 3 weekly generations. The workout use case already does it the right way (`assertFullGenerationAllowed` first, `checkAndTrackFullGeneration` after success).

**Files:** `src/application/rateLimit/GenerationRateLimitService.js`, `GenerateWeeklyDietPlanUseCase.js`, `tests/unit/dietPlan/generateWeeklyDietPlanUseCase.test.js`, rate limit related integration tests.

**Changes**
- Add `assertFullGenerationAllowed(profile)` (read-only, throws `RateLimitExceededError` with the existing Persian message) to `GenerationRateLimitService`, mirroring `WorkoutRateLimitService`.
- Use case order: assert → generate (with D1/D2 retry) → `archiveActiveByUserId` → `create` → **then** `checkAndTrackFullGeneration`. Return `remaining_full_generations` unchanged in shape.
- If creating the plan fails after the AI succeeded, the quota must not be consumed.
- Keep the same behavior for the meal swap quota (check whether `SwapMealUseCase` has the same early-consumption problem and apply the same fix with tests; do not change limits: 3 generations / 7 days, 5 swaps / Tehran day).

**Tests**
- AI failure → quota unchanged; invalid plan after retries → quota unchanged; success → count +1; fourth generation in the window still rejected; expired window resets.

**Checklist**
- [x] `assertFullGenerationAllowed`
- [x] Order changed in generate (and swap, if affected)
- [x] Tests green

**Commit message**
```
fix(diet): consume generation quota only after a plan is saved

Check the weekly limit before calling the AI but track usage after the plan
is validated and stored, so failed generations no longer cost the user an
attempt.
```

---

## Phase D4 — Variety and unit checks (soft validation)

**Files:** `dietPlanValidator.js`, tests.

**Changes** (these are *soft* checks: they add issues that trigger the single D1 retry once, but never cause a 502 on their own — if the retry still violates them, the plan is accepted and the violation is only logged)
- Duplicate meal titles within the week.
- A main staple (normalized ingredient name for rice, bread, pasta, potato; and main protein: chicken, beef/veal, fish, egg, legumes) used in lunch/dinner on more than 3 days.
- More than one bread ingredient (`نان ...`) in a single day.
- Rice / pasta / lentils / beans / meat / fish ingredient without the word `پخته` when the ingredient is weighed in grams → flag (the prompt requires cooked weights).
- Chelo dishes (`چلو`, `چلوکباب`, `زرشک پلو` etc.) containing brown rice → flag.
Keep the word lists in a small config file (`dietVarietyConfig.js`) so they can be extended without touching logic.

**Tests**
- Each rule triggers on a crafted plan; a clean plan produces no issue; soft failures never throw after the retry.

**Checklist**
- [x] Config + checks
- [x] Retry-once integration (soft)
- [x] Tests green

**Commit message**
```
feat(diet): add soft variety and unit checks for generated plans

Flag repeated dishes, over-used staples, double bread in a day, uncooked
weights for cooked foods and brown rice in chelo dishes, and use the flags
to request a single regeneration without failing the request.
```

---

## Phase D5 — Meal swap consistency

**Files:** `MealSwapPromptBuilder.js`, `MealSwapAiClient.js`, `SwapMealUseCase.js`, tests (`tests/integration/mealLog` / swap tests if present).

**Changes**
- Add the same rules to the swap prompt: cooked weights, calories = 4P+4C+9F from real ingredients, no dish or main staple already used in the day (it already receives `otherMealsOfDay`), chelo dishes without brown rice.
- Server side: recompute the swapped meal's `calories` from macros (D2) and verify it stays within ±10% of the replaced meal's calories; otherwise retry once, then fail with the existing error mapping. The meal's slot share must not change.
- Keep the swap quota behavior as fixed in D3.

**Tests**
- Swap result with inconsistent calories is recomputed; out-of-range swap triggers one retry; day total stays within ±5% after the swap.

**Checklist**
- [x] Swap prompt rules
- [x] Server-side recompute and range check
- [x] Tests green

**Commit message**
```
feat(diet): apply the same nutrition rules to meal swaps

Recompute swapped meal calories from macros, keep them within range of the
replaced meal, and add cooked-weight and staple-variety rules to the swap
prompt.
```

---

## Phase D6 — Evaluation script, docs and final integration

**Files:** new `scripts/evaluateDietPlan.js`, `docs/` + README + Postman notes, tests.

**Changes**
- `node scripts/evaluateDietPlan.js <profile.json> <plan.json>` prints, per day: stated calories vs target, macro-derived calories, protein g/kg, slot shares, missing/extra slots, duplicate titles, staple frequency, and an overall 0–100 score using the rules above (calorie adherence 20, calorie/macro consistency 20, goal fit and protein/safety 20, variety/practicality 15, format 10, local food 15 — local food is not machine-checkable, so default it to "n/a" and score out of 85, normalized). Reuses the validator and target modules; no network, no DB.
- Add a test using the three plans from `../حالا میخوام وارد دیتاها.txt` as fixtures (trim them into `tests/fixtures/dietPlanSamples/`), asserting the evaluator flags the known problems (user 3 −18%, dinner mismatch, brown rice every day).
- Docs: README (diet plan generation rules, validation, retry, quota timing), `docs/flutter-client-integration.md` (no contract change; note that generation may take longer because of one retry), Postman description.
- Run the full test suite and report results; report environment blockers honestly.

**Checklist**
- [x] Script + fixtures + tests
- [x] Docs updated
- [x] Full `npm test` run reported

**Commit message**
```
chore(diet): add diet plan evaluation script and document validation rules

Add an offline evaluator that scores a generated plan against the profile,
fixtures built from real samples, and README/integration notes for the new
validation, retry and quota behavior.
```

---

## Review follow-up (applied after D6 review)

- Retry safety: the first plan is kept when it is hard-valid and the retry fails, errors or is worse (`GenerateWeeklyDietPlanUseCase._retryOnce`).
- Protein-range deviations are soft issues (never produce a 502); calories/safety floor/invalid values stay hard.
- Meal calories are recomputed from macros for every generated plan (not only inside scaling); generator output is cloned before normalization.
- Watch the retry rate after deploy: soft variety issues alone trigger the single retry.

## Decision: no "پخته" in names (applied after reviewing real output)

The first cooked-weight rule made the AI write "سوسیس مرغ پخته", "کباب ... پخته" in titles/ingredient names and the validator produced false positives (canned tuna, green peas). Replaced by: weights are as-eaten (plated) weights, calories/macros computed on that basis, and the words "پخته"/"خام" are forbidden in `title`/`name`. The validator no longer checks cooked status (D4 rule removed). Optional app-side note for a future release: "weights are for the ready-to-eat food".

## Decision: realistic variety limits and a soft fat check

Real output showed that a flat "3 days per staple" rule cannot be satisfied with 14 main meals a week (every plan failed it, the retry always fired, and request time reached ~31 s). Limits are now per category (rice 4, chicken 4, legumes 4, red meat 3, fish 3, potato 3, eggs 3, pasta 2); bread is no longer a weekly staple and is only limited to 2 meals per day. A soft check flags days with > 35% of calories from fat (prompt target 20-30%, olive oil at most 2 tablespoons per day). Limits live in `dietVarietyConfig.js`.

## Decision: fewer pointless retries, resilient network handling

Real runs showed soft warnings (fat share, staple counts) surviving the retry unchanged, i.e. a wasted second AI call, and a 502 caused by two consecutive `ECONNRESET` TLS failures. Now: only hard number issues or duplicate dish titles trigger the plan-level retry; the AI client retries transient network/5xx/429 errors up to 3 attempts (1 s, 2 s backoff) and invalid JSON once; fat target is 20-35% with a soft flag above 40%; rice and chicken may appear 5 days.

## Decision: weekly staple skeleton built in code

Variety rules written in the prompt were not followed (rice 6-7 of 7 days even with a limit of 5). `dietWeeklySkeleton.js` now chooses the weekly carbohydrate/protein/breakfast-style table deterministically in code (balanced greedy selection with caps, compatibility pairs, same-day and consecutive-day rules, dietary-preference pools) and the prompt makes it mandatory (system rule 9-الف + user table). Tests: `tests/unit/dietPlan/dietWeeklySkeleton.test.js` (200 random seeds for caps and rules, preferences, edge slot configurations, prompt integration).

## Decision: allergies enforced in code (safety)

A user with the allergy note "ماهی" received a plan with shrimp (Sunday lunch) and trout (Friday dinner): the weekly skeleton had assigned fish twice and the model followed the table. Fix: `dietRestrictions.js` (keyword rules for fish and shellfish (separate: an allergy to one does not forbid the other; "seafood" forbids both), egg, dairy, peanut, nuts, sesame, gluten, legumes, chicken, red meat + preference ids), skeleton pools filtered by restrictions, a hard "forbidden" block in the prompt (and in the swap prompt), a HARD post-check of every meal (title + ingredient names) that triggers the retry and prevents storing a violating plan or swap, and fixtures built from the real failing plan (`tests/fixtures/dietPlanSamples/user_fish_allergy_*.json`).

## Decision: more rice

Rice is the Iranian staple, so the skeleton now makes it the most frequent carbohydrate (5-6 of the 14 main meals, at most one rice meal per day, never in both lunch and dinner of the same day) and the validator no longer limits rice by day count (limit 7). Pasta (2 days), potato (3), red meat (3), fish/shrimp (3), chicken (5) and legumes (4) keep their limits.

## Decision: no back-to-back repeats, rice 6-7 meals

A real plan had "chelo chicken" three meals in a row. The skeleton now compares each meal with the previous one in sequence (yesterday's dinner for lunch): same protein is never allowed and the same non-rice carbohydrate neither; rice may repeat with a different protein and has a weekly minimum of 6 meals. The plan-level retry now logs why it happens (hard flag + first issues).

## Decision: familiar Iranian dishes and snack rotation

Real output used mostly generic titles ("چلو مرغ با سس قارچ", "ماکارونی با سس گوشت") and only one khoresh, and duplicate snack titles ("میوه و مغزها") triggered the costly plan retry. The skeleton table now carries per-meal dish suggestions (`dietDishCatalog.js`) and a distinct restriction-safe snack for each snack slot/day; the prompt asks to prefer traditional dishes and allows up to 3 tablespoons of oil per day without stripping oil from khoresh.

## Operations

- No migration or seed is required for this work (prompt, validation, services and scripts only). Deploy normally; `prisma migrate deploy` runs with no new migration.
- Expect slightly higher AI usage (at most one retry per generation) and slightly longer generation time on retried requests. Log the retry rate and the stated-vs-derived calorie deviation to decide later whether the prompt needs another iteration.
- After deploy, generate plans for three profile types (overweight + exercise, normal weight maintenance, older + obese weight loss) and compare with the evaluation script before announcing.

## Guardrails

- Keep auth, quotas (3 generations / 7 days, 5 swaps / Tehran day), Persian text guard, ownership checks and the API envelope unchanged.
- No new response fields; plans keep the same schema (`days[].meals[slot]` with `title, description, ingredients, calories, proteinG, carbsG, fatG`).
- Never weaken the safety floor; never output a plan below it.
