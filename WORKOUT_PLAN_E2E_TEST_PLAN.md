# Workout Plan E2E Test Plan — Round 2 (after the fixes of commits `f7ff42a` and `1c4d268`)

> **For AI agents:** Read this whole file first. Execute the plan against the **local** backend (`http://localhost:3000`) with the five existing test accounts, generate the workout plans exactly as listed and record **only what section 7 allows** in `/mnt/D/projects/mine/fitSho/text.txt`. Do not change application code, do not run `git commit`/`git push`, do not start/stop the user's server, do not touch the database directly. After recording, stop and report; the owner will ask for the analysis.
> The flows mirror the Flutter app: onboarding (OTP login → name → diet profile) then the workout-profile wizard and plan generation.

## 0. Where Round 1 ended (context)

Round 1 (15 scenarios, 2026-10-08) produced 13 plans and two HTTP 502 (`U4-B` strength 5x5 too long, `U5-A` upper/lower repetition rule). The backend was fixed afterwards: repetition policy by style, a real 5x5 template, split templates inside two-discipline plans, corrective session sizing for short budgets, unique titles, trimming of over-long plans, run/walk interval rounds for Couch-to-5K and interval cardio, repetition-based pilates, rotating cardio accessories. Round 2 re-tests exactly those cases and adds coverage that Round 1 did not exercise (PHUL, 5-day bro split, 6-day PPL, 90-minute and 4-day 5x5, home bodybuilding, shoulder-care, single-discipline yoga, cross-training).

Remaining workout quota of the accounts at the end of Round 1 (`remaining_full_generations`): **U1 0, U2 0, U3 0, U4 1, U5 1** (failed generations did not consume quota).

## 1. Hard limits and rules

- **Quota:** each user may generate at most **3 full workout plans per 7 days**. Round 2 uses exactly 3 scenarios per user, so **reset the workout quota of all five users before starting** (section 2). Never re-run a scenario that returned HTTP 201.
- A failed generation (HTTP 502/5xx) does **not** consume quota: retry that scenario **once** after 20 s; if it fails twice, record both failures and continue.
- HTTP 429 (`RATE_LIMIT_EXCEEDED`) → record it and skip the remaining scenarios of that user.
- Order inside a user: scenario A → B → C. Each scenario = `PUT /workout-profile` then `POST /workout-plans/generate`. Each new generation archives the previous active plan (expected).
- Run users **sequentially** (AI calls take 10-40 s each); no parallel calls.
- Preserve the previous results: copy the current `text.txt` to `/mnt/D/projects/mine/fitSho/text_run1_2026-10-08.txt` (never delete or overwrite an existing backup; `text_backup_2026-10-08.txt` also exists and must stay).

## 2. Prerequisites (stop if any step fails)

```bash
BASE=http://localhost:3000
curl -s $BASE/health      # expect {"status":"UP",... "database":"UP"}
```

1. The server runs with `NODE_ENV=development`; OTP verification accepts the fixed code **`123456`**. If verify returns `INVALID_OTP`, stop and report.
2. **Reset the workout quota of the five users** (the owner approved this for Round 2). Admin credentials come from the owner (env/seed) — never print them, never write them into any file:
   ```bash
   ADMIN_TOKEN=$(curl -s -X POST $BASE/api/v1/admin/auth/login -H 'Content-Type: application/json' \
     -d "{\"mobile\":\"$ADMIN_MOBILE\",\"password\":\"$ADMIN_PASSWORD\",\"deviceId\":\"e2e-admin\"}" | jq -r '.accessToken // .data.accessToken')
   # find user ids by mobile
   curl -s "$BASE/api/v1/admin/users?search=0999999991" -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.data.items // .items'
   # reset ONLY the workout quota of each of the five users
   curl -s -X POST $BASE/api/v1/admin/users/<USER_ID>/reset-quotas -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H 'Content-Type: application/json' -d '{"target":"workout"}'
   ```
   If admin credentials are not available, ask the owner; **do not guess passwords**. Without a reset only `U4-A` and `U5-A` below can run (U4 and U5 have one generation left); say so in the report.
3. Verify the reset: after login, `GET /api/v1/workout-plans` shows `remaining_full_generations: 3` for each user (that field also appears in the generate response; if it is missing from GET, check it on the first generate response instead).

## 3. API reference (all JSON, `Content-Type: application/json`)

Authenticated calls need `Authorization: Bearer <accessToken>`. Success envelope: `{ "success": true, "data": ... }`. Auth endpoints (`otp/verify`, `refresh`) return tokens at the top level.

| Step | Method + path | Body / notes |
|---|---|---|
| Health | `GET /health` | — |
| Request OTP | `POST /api/v1/auth/otp/request` | `{ "mobileNumber": "09999999919", "deviceId": "e2e-device-19" }` |
| Verify OTP | `POST /api/v1/auth/otp/verify` | `{ "mobileNumber": "09999999919", "otpCode": "123456", "deviceId": "e2e-device-19" }` → `accessToken` |
| Diet profile | `GET /api/v1/diet-profile` | already created in Round 1; if a user has none (`404`), create it with the body of section 4 via `PUT /api/v1/diet-profile` |
| **Save workout profile** | `PUT /api/v1/workout-profile` | body per scenario (section 5); returns `shouldRegeneratePlan` |
| **Generate plan** | `POST /api/v1/workout-plans/generate` | no body; 201 with `sessions`, `remaining_full_generations`, `remaining_exercise_swaps` |
| Admin | `POST /api/v1/admin/auth/login`, `GET /api/v1/admin/users?search=`, `POST /api/v1/admin/users/:id/reset-quotas` | only for the quota reset |

Errors to expect: `422 MEDICAL_REFERRAL_REQUIRED` (heart condition/pregnancy/recent surgery or pain ≥ 7), `400` validation, `502` AI/validation failure (the message lists the failed hard checks — record it fully), `429` quota.

### Helper (bash + curl + jq) — quiet by default

```bash
BASE=http://localhost:3000
OUT=/mnt/D/projects/mine/fitSho/text.txt

login() { # $1 mobile  $2 deviceId -> prints access token (nothing is written to $OUT)
  curl -s -X POST $BASE/api/v1/auth/otp/request -H 'Content-Type: application/json' \
    -d "{\"mobileNumber\":\"$1\",\"deviceId\":\"$2\"}" >/dev/null
  curl -s -X POST $BASE/api/v1/auth/otp/verify -H 'Content-Type: application/json' \
    -d "{\"mobileNumber\":\"$1\",\"otpCode\":\"123456\",\"deviceId\":\"$2\"}" | jq -r .accessToken
}

# $1 METHOD $2 path $3 token $4 json body (optional) $5 "full" to record the response body (default: status only)
call() {
  local start=$(date +%s%3N); local tmp=$(mktemp)
  local code=$(curl -s -o "$tmp" -w '%{http_code}' -X "$1" "$BASE$2" -H "Authorization: Bearer $3" \
    -H 'Content-Type: application/json' ${4:+-d "$4"})
  local ms=$(( $(date +%s%3N) - start ))
  { echo "--- $1 $2  (HTTP $code, ${ms} ms) ---"
    [ -n "$4" ] && { echo "REQUEST:"; echo "$4" | jq -c .; }
    if [ "$5" = "full" ] || [ "$code" -ge 400 ]; then echo "RESPONSE:"; jq . "$tmp" 2>/dev/null || cat "$tmp"; fi
    echo; } >> "$OUT"
  cp "$tmp" /tmp/last_response.json; rm -f "$tmp"; echo "$code"
}
```
(Responses of calls other than the generate call are **not** stored unless they are errors; see section 7.)

## 4. Users (diet profiles already exist; shown only for re-creation)

`deviceId` = `e2e-device-<last two digits>`. Meal slots keep defaults.

| User | Mobile | Diet profile body (only if missing) |
|---|---|---|
| U1 | 09999999919 | `{"age":28,"heightCm":178,"weightKg":82,"gender":"male","job":"برنامه‌نویس","goal":"muscle_gain","activityLevel":"moderate","doesExercise":true,"exerciseType":"بدنسازی","exerciseDaysPerWeek":4,"dietaryPreferences":[],"allergiesNotes":null}` |
| U2 | 09999999929 | `{"age":31,"heightCm":165,"weightKg":68,"gender":"female","job":"کارمند","goal":"weight_loss","activityLevel":"light","doesExercise":true,"exerciseType":"تمرین در خانه","exerciseDaysPerWeek":3,"dietaryPreferences":[],"allergiesNotes":null}` |
| U3 | 09999999939 | `{"age":52,"heightCm":172,"weightKg":95,"gender":"male","job":"بازنشسته","goal":"weight_loss","activityLevel":"sedentary","doesExercise":false,"dietaryPreferences":[],"allergiesNotes":null}` |
| U4 | 09999999949 | `{"age":24,"heightCm":168,"weightKg":58,"gender":"female","job":"دانشجو","goal":"fitness","activityLevel":"moderate","doesExercise":true,"exerciseType":"پیلاتس و کاردیو","exerciseDaysPerWeek":4,"dietaryPreferences":[],"allergiesNotes":null}` |
| U5 | 09999999959 | `{"age":35,"heightCm":180,"weightKg":78,"gender":"male","job":"مهندس","goal":"maintenance","activityLevel":"active","doesExercise":true,"exerciseType":"بدنسازی و فانکشنال","exerciseDaysPerWeek":4,"dietaryPreferences":[],"allergiesNotes":null}` |

## 5. Round 2 scenarios (15 = 3 per user)

Common fields not repeated: `medicalConditions: []`, `injuryNotes: null`, `painLevel: 0`, `injuryAreas: []`, `equipment: []` (gym = all gym equipment), `secondaryGoal: null` unless listed. All bodies were checked against the config rules (style level/day ranges, goal ↔ discipline compatibility, ≤ 2 disciplines, ≤ 2 injury areas, `painLevel` 0 when no injury area).

Legend of "Retest" = case that failed or was weak in Round 1; "New" = not covered in Round 1.

| ID | User | Title | `PUT /api/v1/workout-profile` body | What it verifies |
|---|---|---|---|---|
| R2-U1-A | 09999999919 | Retest: PPL + HIIT, 5 d, 60 min | `{"disciplines":["bodybuilding","fitness"],"styles":{"bodybuilding":"push_pull_legs","fitness":"hiit"},"primaryGoal":"muscle_gain","secondaryGoal":"fat_loss","level":"intermediate","daysPerWeek":5,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Sessions 1/3/5 must be real Push, Pull and Legs days (chest and quad/hamstring exercises present, no arm exercises in the legs day); sessions 2/4 HIIT circuits with ~10 stations |
| R2-U1-B | 09999999919 | New: PHUL, 4 d, 75 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"phul"},"primaryGoal":"muscle_gain","secondaryGoal":"strength","level":"advanced","daysPerWeek":4,"sessionMinutes":75,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | PHUL has no dedicated template: check power vs hypertrophy structure, muscle coverage, time fill |
| R2-U1-C | 09999999919 | New: bro split 5 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"bro_split"},"primaryGoal":"muscle_gain","secondaryGoal":null,"level":"intermediate","daysPerWeek":5,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | 5-day bro split (templates exist for 3/4 days): one muscle group per day, abs/traps/forearms present, no repeated mains |
| R2-U2-A | 09999999929 | New: cross training at home, 4 d, 45 min | `{"disciplines":["fitness"],"styles":{"fitness":"cross_training"},"primaryGoal":"fat_loss","secondaryGoal":"strength","level":"intermediate","daysPerWeek":4,"sessionMinutes":45,"location":"home","equipment":["dumbbell","kettlebell","mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Circuit template for cross training, home equipment filter, no walking as a main |
| R2-U2-B | 09999999929 | New: home full body, 2 d, 45 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"full_body"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"beginner","daysPerWeek":2,"sessionMinutes":45,"location":"home","equipment":["dumbbell","bench","resistance_band"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Bodybuilding at home with limited equipment, 2-day full-body coverage |
| R2-U2-C | 09999999929 | New: single-discipline yoga, 3 d, 60 min | `{"disciplines":["flexibility"],"styles":{"flexibility":"yoga_basic"},"primaryGoal":"flexibility","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":60,"location":"home","equipment":["mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | 9-12 poses per session, 45-s holds for beginners, time fill ≥ 75%, repeated poses only because of the small pool |
| R2-U3-A | 09999999939 | Retest: walking progression, 3 d, 30 min | `{"disciplines":["cardio"],"styles":{"cardio":"walking_progression"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":30,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":["hypertension"],"injuryNotes":null,"painLevel":0}` | Three **different** titles; accessories not identical in all three sessions; ≥ 70% time fill |
| R2-U3-B | 09999999939 | Retest: knee care + mobility, 5 d, 30 min | `{"disciplines":["corrective","flexibility"],"styles":{"corrective":"knee_care","flexibility":"mobility"},"primaryGoal":"pain_relief","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":5,"sessionMinutes":30,"location":"gym","equipment":[],"injuryAreas":["knee"],"medicalConditions":[],"injuryNotes":"چند سال پیش منیسک زانو را عمل کردم","painLevel":2}` | Knee-care sessions with 3-4 mains each, total ≤ 110% of 30 min (Round 1: 114-117%) |
| R2-U3-C | 09999999939 | New: shoulder care + LISS, 3 d, 45 min | `{"disciplines":["corrective","cardio"],"styles":{"corrective":"shoulder_care","cardio":"liss"},"primaryGoal":"pain_relief","secondaryGoal":"endurance","level":"beginner","daysPerWeek":3,"sessionMinutes":45,"location":"gym","equipment":[],"injuryAreas":["shoulder"],"medicalConditions":["hypertension"],"injuryNotes":"درد شانه چپ هنگام بالا بردن دست","painLevel":3}` | Shoulder-care region template (rotator cuff, scapular, thoracic) plus a cardio block that does not load the shoulder |
| R2-U4-A | 09999999949 | Retest: strength 5x5, 3 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"strength_5x5"},"primaryGoal":"strength","secondaryGoal":null,"level":"intermediate","daysPerWeek":3,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | **Must return 201** (Round 1: 502). 3 lifts at 5×5 with ≥ 120 s rest + 1 abs accessory, A/B alternation, 60-65 minutes |
| R2-U4-B | 09999999949 | New: strength 5x5, 4 d, 90 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"strength_5x5"},"primaryGoal":"strength","secondaryGoal":"muscle_gain","level":"intermediate","daysPerWeek":4,"sessionMinutes":90,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Larger budget → 4 lifts (squat, bench/press, row/hinge, pull) + abs, within 90 minutes |
| R2-U4-C | 09999999949 | Retest: pilates + interval cardio, 4 d, 60 min | `{"disciplines":["flexibility","cardio"],"styles":{"flexibility":"pilates_basic","cardio":"interval_cardio"},"primaryGoal":"general_fitness","secondaryGoal":"flexibility","level":"intermediate","daysPerWeek":4,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Pilates items as 3 sets × 10-12 reps (no 60-s holds); interval cardio block as hard/easy rounds (e.g. 10 × 60 s / 60 s) |
| R2-U5-A | 09999999959 | Retest: upper/lower with shoulder+wrist injury, 4 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"upper_lower"},"primaryGoal":"muscle_gain","secondaryGoal":"strength","level":"intermediate","daysPerWeek":4,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":["shoulder","wrist"],"medicalConditions":[],"injuryNotes":"درد خفیف شانه راست هنگام پرس بالای سر","painLevel":3}` | **Must return 201** (Round 1: 502 repetition rule). No exercise contraindicated for shoulder/wrist |
| R2-U5-B | 09999999959 | Retest: Couch-to-5K + stretching, 3 d, 40 min | `{"disciplines":["cardio","flexibility"],"styles":{"cardio":"couch_to_5k","flexibility":"stretching"},"primaryGoal":"endurance","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":3,"sessionMinutes":40,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Treadmill run/walk rounds (beginner: 60 s run / 120 s walk, ~8 rounds) instead of one flat block; stretching sessions ≥ 75% (≥ 10 stretches) |
| R2-U5-C | 09999999959 | New: 6-day PPL with low-back pain, 6 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"push_pull_legs"},"primaryGoal":"muscle_gain","secondaryGoal":null,"level":"advanced","daysPerWeek":6,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":["low_back_pain"],"medicalConditions":[],"injuryNotes":null,"painLevel":2}` | 6-day cycle (each muscle twice), low-back caution (no heavy spinal-loading choices that are contraindicated), distinct titles |

Scenario letters inside a user are the execution order (A → B → C).

## 6. Execution procedure

1. Do the prerequisites of section 2 (health, **quota reset**, backup copy of the old `text.txt`).
2. Create a new `text.txt` that starts with the header (see section 7). Then for each user U1…U5 in order:
   1. `token=$(login <mobile> e2e-device-<nn>)`; if empty → record the failure and continue with the next user. Do **not** write the login response anywhere.
   2. For scenarios A, B, C: write the scenario header, `call PUT /api/v1/workout-profile <body> <token>` (status only), then `call POST /api/v1/workout-plans/generate <token> "" full` (full response is recorded).
   3. If a generate call returns ≥ 500, wait 20 s and retry it **once**; record both attempts (the second one in full).
3. Section header format (use exactly this so the owner's scripts can split the file):

```
================================================================================
USER 09999999919 (U1) | SCENARIO A | R2-U1-A Retest: PPL + HIIT, 5 d, 60 min
================================================================================
```
4. Between users write `############ END USER 09999999919 ############`.
5. After all runs fill the summary table at the top.

## 7. What to write into `text.txt` — and what NOT to write

**Write (and only this):**
1. Header: date/time, server URL, `git log --oneline -1` of `fitsho-backend`.
2. Summary table, one row per scenario: `ID | HTTP | duration | sessions | per-session estimated minutes vs budget | notes (retry, error codes, remaining generations)`. Estimated minutes: 40 s per set + rest + 60 s transition per gym main exercise (the same formula as Round 1); write `N/A` for failures.
3. Per scenario: the section header, the **request line + compact request body of `PUT /workout-profile` with its HTTP status only**, and the **full generate response** (pretty JSON, HTTP status and duration). For errors write the status and the full error body (502 messages list the failed hard checks).
4. A short "Run log": quota reset result (only "done" / "failed", no credentials), retries, skipped scenarios, anything unexpected.

**Do NOT write (this was noise in Round 1 and made the file ~500 KB):**
- OTP request/verify requests or responses (they contain access/refresh tokens), `Authorization` headers, admin credentials, any token or password.
- `GET /api/v1/workout-profile/options` (huge, unchanged) and `GET /api/v1/diet-profile/options`.
- `PATCH/GET /api/v1/auth/me`, diet-profile requests and responses (profiles already exist; just confirm HTTP 200 in the run log if you had to create one).
- `GET /api/v1/workout-plans` (active plan) and history: the generate response already contains the full plan.
- The negative `MEDICAL_REFERRAL_REQUIRED` checks and the exercise-swap smoke test: already verified in Round 1; do not repeat them.
- The `PUT /workout-profile` **response body** (it only echoes the profile) — keep the status code only.
- Any data of Round 1 (it stays in `text_run1_2026-10-08.txt`), server dev prompt logs, stack traces, or your own commentary inside the JSON blocks.

## 8. Acceptance checklist for the run itself

- [ ] Quota reset done for the 5 users (log "done"); old results backed up as `text_run1_2026-10-08.txt`
- [ ] 15 scenarios attempted; every 201 generate response stored in full; failures stored with status and full body
- [ ] `R2-U4-A` and `R2-U5-A` returned 201 (or their 502 messages are recorded in full)
- [ ] No scenario with a 201 was repeated; `remaining_full_generations` goes 2 → 1 → 0 per user that succeeded three times
- [ ] `text.txt` contains none of the "do NOT write" items and is far smaller than Round 1 (expect roughly 150-250 KB)
- [ ] No source files or database rows were modified by hand; no credentials appear in any file

## 9. What the owner will review afterwards (context only)

PPL/PHUL/bro-split muscle coverage and day structure, 5x5 prescription and time (60 and 90 min), upper/lower with injuries (no contraindicated exercises, no 502), interval rounds for Couch-to-5K and interval cardio, pilates reps, yoga flow size and pose repetition, accessory rotation and unique titles, short-session corrective sizing, home-equipment correctness, time fill vs budget per style, caution-mode safety for knee/shoulder/low-back users, and the retry/fallback behavior visible in the 502 messages.
