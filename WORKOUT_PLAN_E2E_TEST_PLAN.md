# Workout Plan E2E Test Plan — 5 test users × 3 scenarios

> **For AI agents:** Read this whole file first. Execute the plan against the **local** backend (`http://localhost:3000`), create the five test accounts through the real API, generate the workout plans exactly as listed and record **every request and response** in `../text.txt` (path from this file: `/mnt/D/projects/mine/fitSho/text.txt`). Do not change application code, do not run `git commit`/`git push`, do not start/stop the user's server, do not touch the database directly. After recording, stop and report; the owner will ask for the analysis.
> The flows below mirror what the Flutter app does: onboarding (OTP login → name → diet profile) and then the workout profile wizard (disciplines → styles/level → goals → conditions → injuries) followed by plan generation.

## 1. Hard limits and rules

- **Quota:** each user may generate at most **3 full workout plans per 7 days** (`remaining_full_generations` in the generate response). This plan uses exactly 3 scenarios per user, so there is **no spare generation**. Never re-run a scenario that returned HTTP 201.
- A failed generation (HTTP 502/5xx from the AI) does **not** consume quota: retry that scenario **once** after 20 s. If it fails twice, record both failures and continue with the next scenario.
- If a response is 429 (`RATE_LIMIT_EXCEEDED`) record it and skip the remaining scenarios of that user. To reset quotas for a user (only if the owner asked for a re-run): admin login (`POST /api/v1/admin/auth/login`, credentials from the owner's `.env`/seed, never print them) then `POST /api/v1/admin/users/:id/reset-quotas`.
- Order inside a user: diet profile (once) → scenario A → B → C. Each scenario = `PUT /workout-profile` then `POST /workout-plans/generate`. Each new generation archives the previous active plan (that is expected).
- Run users **sequentially** (AI calls take 15-60 s each); do not parallelize.
- Preserve the previous `text.txt`: copy it to `../text_backup_2026-10-08.txt` before writing (never delete it).

## 2. Prerequisites check (stop if any fails)

```bash
BASE=http://localhost:3000
curl -s $BASE/health                     # expect {"status":"UP",... "database":"UP"}
```
- The server must run with `NODE_ENV=development` (the repo `.env` does). In this mode OTP verification accepts the fixed code **`123456`** (`DEV_OTP` in `AuthService.js`); if `SMS_IR_SANDBOX_API_KEY` is empty the code is also `123456` (noop mode). If verify returns `INVALID_OTP`, stop and report.
- Optional: if the owner's server terminal shows the `AI PROMPT LOG (DEV)` blocks, ask the owner to paste them; otherwise skip (you cannot read another process' terminal).

## 3. API reference (all JSON, `Content-Type: application/json`)

Authenticated calls need `Authorization: Bearer <accessToken>`. Success envelope: `{ "success": true, "data": ... }`. Auth endpoints (`otp/verify`, `refresh`) return tokens at the top level.

| Step | Method + path | Body / notes |
|---|---|---|
| Health | `GET /health` | — |
| Request OTP | `POST /api/v1/auth/otp/request` | `{ "mobileNumber": "09999999919", "deviceId": "e2e-device-19" }` |
| Verify OTP (creates the account on first login) | `POST /api/v1/auth/otp/verify` | `{ "mobileNumber": "09999999919", "otpCode": "123456", "deviceId": "e2e-device-19" }` → `accessToken`, `refreshToken` |
| Set display name (onboarding name step) | `PATCH /api/v1/auth/me` | `{ "name": "..." }` |
| Current user | `GET /api/v1/auth/me` | — |
| Diet options | `GET /api/v1/diet-profile/options` | goals, activity levels, genders, preferences |
| **Create diet profile** (required before any workout profile) | `PUT /api/v1/diet-profile` | see §4 |
| Workout options | `GET /api/v1/workout-profile/options` | disciplines, styles (`minDays/maxDays/recommendedDays/levels`), goals, levels, equipment, injuryAreas, medicalConditions |
| **Save workout profile** (wizard) | `PUT /api/v1/workout-profile` | see §5; returns `shouldRegeneratePlan` |
| Read workout profile | `GET /api/v1/workout-profile` | — |
| **Generate plan** | `POST /api/v1/workout-plans/generate` | no body; 201 with `sessions`, `remaining_full_generations`, `remaining_exercise_swaps` |
| Active plan | `GET /api/v1/workout-plans` | — |
| History | `GET /api/v1/workout-plans/history?page=1&limit=10` | — |
| Swap one exercise (optional, 5/day) | `POST /api/v1/workout-plans/:id/swap-exercise` | `{ "sessionId": "session_1", "itemId": "<itemId>" }` — only for U1-A as a smoke check |
| Admin quota reset (only on request) | `POST /api/v1/admin/auth/login`, `POST /api/v1/admin/users/:id/reset-quotas` | needs admin token |

Error shapes to expect: `422 MEDICAL_REFERRAL_REQUIRED` (heart condition / pregnancy / recent surgery selected or pain ≥ 7), `400 ValidationError` (profile rules), `502` (AI failure), `429` (quota).

### Helper (bash + curl + jq)

```bash
BASE=http://localhost:3000
OUT=/mnt/D/projects/mine/fitSho/text.txt

login() { # $1 mobile  $2 deviceId  -> prints access token
  curl -s -X POST $BASE/api/v1/auth/otp/request -H 'Content-Type: application/json' \
    -d "{\"mobileNumber\":\"$1\",\"deviceId\":\"$2\"}" >/dev/null
  curl -s -X POST $BASE/api/v1/auth/otp/verify -H 'Content-Type: application/json' \
    -d "{\"mobileNumber\":\"$1\",\"otpCode\":\"123456\",\"deviceId\":\"$2\"}" | jq -r .accessToken
}

call() { # $1 METHOD $2 path $3 token [$4 json body]  -> appends request/response to $OUT, prints HTTP code
  local start=$(date +%s%3N)
  local tmp=$(mktemp)
  local code=$(curl -s -o "$tmp" -w '%{http_code}' -X "$1" "$BASE$2" \
    -H "Authorization: Bearer $3" -H 'Content-Type: application/json' ${4:+-d "$4"})
  local ms=$(( $(date +%s%3N) - start ))
  { echo "--- REQUEST: $1 $2  (HTTP $code, ${ms} ms) ---"; [ -n "$4" ] && echo "$4" | jq .; echo "--- RESPONSE ---"; jq . "$tmp" 2>/dev/null || cat "$tmp"; echo; } >> "$OUT"
  rm -f "$tmp"; echo "$code"
}
```
(Run each user in its own shell block; the helper only appends to `text.txt`.)

## 4. Test users and their diet profiles (onboarding)

`deviceId` must be the same for request and verify of a user; use `e2e-device-<last two digits>`. Meal slots keep their defaults (breakfast, lunch, dinner enabled). `exerciseType`/`exerciseDaysPerWeek` are **required when `doesExercise` is true and must be omitted when false**. Use only available dietary preferences (`vegan`, `vegetarian`, `halal`, `gluten_free`, `dairy_free`).

| User | Mobile | Name | Diet profile body |
|---|---|---|---|
| U1 | 09999999919 | تست یک | `{"age":28,"heightCm":178,"weightKg":82,"gender":"male","job":"برنامه‌نویس","goal":"muscle_gain","activityLevel":"moderate","doesExercise":true,"exerciseType":"بدنسازی","exerciseDaysPerWeek":4,"dietaryPreferences":[],"allergiesNotes":null}` |
| U2 | 09999999929 | تست دو | `{"age":31,"heightCm":165,"weightKg":68,"gender":"female","job":"کارمند","goal":"weight_loss","activityLevel":"light","doesExercise":true,"exerciseType":"تمرین در خانه","exerciseDaysPerWeek":3,"dietaryPreferences":[],"allergiesNotes":null}` |
| U3 | 09999999939 | تست سه | `{"age":52,"heightCm":172,"weightKg":95,"gender":"male","job":"بازنشسته","goal":"weight_loss","activityLevel":"sedentary","doesExercise":false,"dietaryPreferences":[],"allergiesNotes":null}` |
| U4 | 09999999949 | تست چهار | `{"age":24,"heightCm":168,"weightKg":58,"gender":"female","job":"دانشجو","goal":"fitness","activityLevel":"moderate","doesExercise":true,"exerciseType":"پیلاتس و کاردیو","exerciseDaysPerWeek":4,"dietaryPreferences":[],"allergiesNotes":null}` |
| U5 | 09999999959 | تست پنج | `{"age":35,"heightCm":180,"weightKg":78,"gender":"male","job":"مهندس","goal":"maintenance","activityLevel":"active","doesExercise":true,"exerciseType":"بدنسازی و فانکشنال","exerciseDaysPerWeek":4,"dietaryPreferences":[],"allergiesNotes":null}` |

## 5. Workout scenarios (3 per user = 15 generations)

All scenarios were checked against the config rules: style level/day ranges (single discipline: the style's `minDays-maxDays`; two disciplines: 2-6), goal ↔ discipline compatibility, at most 2 disciplines, at most 2 injury areas, `painLevel` must be 0 when `injuryAreas` is empty, `sessionMinutes` 10-180. Common fields not repeated below: `medicalConditions: []`, `injuryNotes: null`, `painLevel: 0`, `injuryAreas: []`, `secondaryGoal: null` unless listed.

| ID | User | Title | Workout profile body (`PUT /api/v1/workout-profile`) | What it tests |
|---|---|---|---|---|
| U1-A | 09999999919 | Advanced bro split, 3 d, 90 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"bro_split"},"primaryGoal":"muscle_gain","secondaryGoal":null,"level":"advanced","daysPerWeek":3,"sessionMinutes":90,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Regression of the good case: time fill ≥ 70%, leg extension/curl, traps, forearms, abs |
| U1-B | 09999999919 | PPL, 5 d, 75 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"push_pull_legs"},"primaryGoal":"muscle_gain","secondaryGoal":"strength","level":"intermediate","daysPerWeek":5,"sessionMinutes":75,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Repeating split cycle, compound repeats policy, goal priority |
| U1-C | 09999999919 | Bodybuilding + HIIT, 5 d, 60 min | `{"disciplines":["bodybuilding","fitness"],"styles":{"bodybuilding":"push_pull_legs","fitness":"hiit"},"primaryGoal":"muscle_gain","secondaryGoal":"fat_loss","level":"intermediate","daysPerWeek":5,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Two-discipline theme alternation, circuit template, distinct titles |
| U2-A | 09999999929 | Home circuit, 3 d, 45 min | `{"disciplines":["fitness"],"styles":{"fitness":"circuit"},"primaryGoal":"fat_loss","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":45,"location":"home","equipment":["dumbbell","resistance_band","mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Home equipment filter, circuit stations, beginner volume |
| U2-B | 09999999929 | Bodyweight only, 4 d, 30 min | `{"disciplines":["fitness"],"styles":{"fitness":"bodyweight"},"primaryGoal":"fat_loss","secondaryGoal":"general_fitness","level":"beginner","daysPerWeek":4,"sessionMinutes":30,"location":"home","equipment":["none"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | No-equipment pool, short session counts (3-4 movements) |
| U2-C | 09999999929 | HIIT + Yoga, 4 d, 45 min | `{"disciplines":["fitness","flexibility"],"styles":{"fitness":"hiit","flexibility":"yoga_basic"},"primaryGoal":"fat_loss","secondaryGoal":"flexibility","level":"intermediate","daysPerWeek":4,"sessionMinutes":45,"location":"home","equipment":["mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Circuit + pose-flow templates together, home, 45-minute flow size |
| U3-A | 09999999939 | Walking progression, 3 d, 30 min | `{"disciplines":["cardio"],"styles":{"cardio":"walking_progression"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":30,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":["hypertension"],"injuryNotes":null,"painLevel":0}` | Cardio-block for an older obese user, hypertension (allowed, no referral) |
| U3-B | 09999999939 | Disc care + LISS, 4 d, 45 min | `{"disciplines":["corrective","cardio"],"styles":{"corrective":"low_back_disc","cardio":"liss"},"primaryGoal":"pain_relief","secondaryGoal":"fat_loss","level":"beginner","daysPerWeek":4,"sessionMinutes":45,"location":"gym","equipment":[],"injuryAreas":["low_back_disc"],"medicalConditions":["hypertension"],"injuryNotes":"دیسک کمر دارم و گاهی درد به پا می‌زند","painLevel":3}` | Corrective low-back template, caution mode, safety notes |
| U3-C | 09999999939 | Knee care + Mobility, 5 d, 30 min | `{"disciplines":["corrective","flexibility"],"styles":{"corrective":"knee_care","flexibility":"mobility"},"primaryGoal":"pain_relief","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":5,"sessionMinutes":30,"location":"gym","equipment":[],"injuryAreas":["knee"],"medicalConditions":[],"injuryNotes":"چند سال پیش منیسک زانو را عمل کردم","painLevel":2}` | Free-text surgery note → caution mode, short corrective sessions |
| U4-A | 09999999949 | Full body, 3 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"full_body"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Full-body A/B repetition policy, beginner female |
| U4-B | 09999999949 | Strength 5x5, 3 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"strength_5x5"},"primaryGoal":"strength","secondaryGoal":null,"level":"intermediate","daysPerWeek":3,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | 5x5 prescription (5 sets × 5 reps, long rests), A/B alternation |
| U4-C | 09999999949 | Pilates + Interval cardio, 4 d, 60 min | `{"disciplines":["flexibility","cardio"],"styles":{"flexibility":"pilates_basic","cardio":"interval_cardio"},"primaryGoal":"general_fitness","secondaryGoal":"flexibility","level":"intermediate","daysPerWeek":4,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Pilates pose flow (generic pool) and interval cardio blocks |
| U5-A | 09999999959 | Upper/Lower with shoulder+wrist injury, 4 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"upper_lower"},"primaryGoal":"muscle_gain","secondaryGoal":"strength","level":"intermediate","daysPerWeek":4,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":["shoulder","wrist"],"medicalConditions":[],"injuryNotes":"درد خفیف شانه راست هنگام پرس بالای سر","painLevel":3}` | Upper-body injury filtering (contraindications), upper/lower alternation |
| U5-B | 09999999959 | Functional at home, 3 d, 45 min | `{"disciplines":["fitness"],"styles":{"fitness":"functional"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"intermediate","daysPerWeek":3,"sessionMinutes":45,"location":"home","equipment":["dumbbell","kettlebell","resistance_band","mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Functional circuit with kettlebell/dumbbell/band equipment |
| U5-C | 09999999959 | Couch-to-5K + Stretching, 3 d, 40 min | `{"disciplines":["cardio","flexibility"],"styles":{"cardio":"couch_to_5k","flexibility":"stretching"},"primaryGoal":"endurance","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":3,"sessionMinutes":40,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Run/walk blocks and a stretching flow (different themes per session) |

### Negative checks (do **not** consume quota; run once for U3 after U3-C, record the responses)

1. `PUT /workout-profile` with `"medicalConditions":["heart_condition"]` (other fields as U3-A) → profile is saved; then `POST /workout-plans/generate` must return **422 `MEDICAL_REFERRAL_REQUIRED`**.
2. `PUT /workout-profile` with `"injuryAreas":["knee"],"painLevel":7` → generate must return **422 `MEDICAL_REFERRAL_REQUIRED`**.
3. Restore U3-C's profile afterwards (so the stored profile matches the last generated plan).

## 6. Execution procedure (per user)

1. Copy the old `text.txt` to `text_backup_2026-10-08.txt` (only once, before the first write), then create a new `text.txt` that starts with a header line (date, server URL, git branch/commit of `fitsho-backend` read with `git log --oneline -1`).
2. For each user in order U1…U5:
   1. `token=$(login <mobile> e2e-device-<nn>)`; if empty → record the failure and continue with the next user.
   2. `call PATCH /api/v1/auth/me` with the name; `call GET /api/v1/auth/me`.
   3. `call PUT /api/v1/diet-profile` with the user's diet body (expect 200; record `bmi` and `dailyCalorieTarget`).
   4. `call GET /api/v1/workout-profile/options` **only once for the first user** (record it; it is large).
   5. For scenario A, B, C: write a section header, then `call PUT /api/v1/workout-profile` (expect 200), then `call POST /api/v1/workout-plans/generate` (expect 201; record the duration shown by the helper), then `call GET /api/v1/workout-plans` only for the **first** scenario of each user (to confirm the active plan format).
   6. U1-A only: also one `POST .../swap-exercise` smoke test using the first main `itemId` of `session_1`.
3. Section header format (use exactly this so the analysis scripts can split the file):

```
================================================================================
USER 09999999919 (U1) | SCENARIO A | Advanced bro split, 3 d, 90 min
================================================================================
```
4. Between users write `############ END USER 09999999919 ############`.

## 7. Output file layout (`../text.txt`)

1. Header (date, server, commit).
2. **Summary table** (filled at the end; write it at the top after all runs, or at the bottom if rewriting the file is awkward — say which in your report): one row per scenario: `ID | HTTP | duration | sessions | per-session estimated minutes vs budget (use the formula 40 s per set + rest + 60 s per gym main exercise) | notes (errors, retries, remaining generations)`.
3. Per-user sections with every request/response in order (diet profile, workout profile, generate, active plan).
4. Negative checks section.
5. A final "Run log" with anything unexpected (failed calls, retries, skipped scenarios, quota messages).

## 8. Acceptance checklist for the run itself

- [ ] 5 accounts created through OTP (`123456`), names set, diet profiles saved (HTTP 200)
- [ ] 15 scenarios attempted; every 201 response stored in full; failures stored with status and body
- [ ] No scenario with a 201 was repeated (quota respected); `remaining_full_generations` goes 2 → 1 → 0 for each user that succeeded three times
- [ ] Negative checks recorded (422 expected twice)
- [ ] `text.txt` follows the layout above; the old file is preserved as `text_backup_2026-10-08.txt`
- [ ] No source files or database rows were modified by hand; no credentials were written into any file

## 9. What the owner will review afterwards (for context, not for the executor)

Time fill vs budget per style, muscle/slot coverage (bodybuilding), cardio-block and pose-flow structure, injury safety (no impact/ballistic for cautioned users), repetition policy per style, title uniqueness, home-equipment correctness, 5x5 prescription, two-discipline theme alternation, retry/fallback behavior seen in the server log, and the validation messages for the negative checks.
