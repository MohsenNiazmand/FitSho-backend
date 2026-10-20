# Workout Plan E2E Test Plan — Round 3 (after the fixes of commits `ed4f9e8` and `ba174e2`)

> **For AI agents:** Read this whole file first. Execute the plan against the **local** backend (`http://localhost:3000`) with the five existing test accounts, generate the workout plans exactly as listed and record **only what section 7 allows** in `/mnt/D/projects/mine/fitSho/text.txt` (the file currently holds Round 2: back it up first, see section 1). Do not change application code, do not run `git commit`/`git push`, do not start/stop the user's server, do not touch the database directly. After recording, stop and report; the owner will ask for the analysis.
> The flows mirror the Flutter app: onboarding (OTP login → name → diet profile) then the workout-profile wizard and plan generation.

## 0. Where Round 2 ended (context)

- Round 1 (2026-10-08, 15 scenarios): 13 plans, two HTTP 502. Round 2 (same day, after the first batch of fixes): **14 of 15 plans**; both Round-1 failures (strength 5x5, upper/lower with injuries) passed.
- Round 2 still showed: **R2-U2-C** (single-discipline beginner yoga, 60 min) returned 502 because the suggested prescription filled only ~60% of the session; **PHUL** had no template (lower day contained upper-body exercises); a beginner received the advanced-only `nordic_hamstring_curl` (the local database still has the removed `elite` level on 34 exercises, which the old level filter treated as "beginner"); the upper day of an injured upper/lower user contained a hip thrust and a leg raise (slots emptied by injury filters were filled with random exercises); 30-minute walking sessions took 110-113% of the budget; the 60-minute 5x5 took 108-110%.
- Fixes since then: calibrated yoga/pilates/stretching flow sizes (beginners 3 rounds), real PHUL template, `elite` treated as `advanced` in the level filter (unknown levels never widen access), injury-emptied slots stay in the same body region (upper/lower/core) or are dropped, 5x5 rests of 120 s for budgets under 75 min.
- Workout quota left after Round 2 (`remaining_full_generations`): **U1 0, U2 1, U3 0, U4 0, U5 0** → reset all five before starting (section 2).

## 1. Hard limits and rules

- **Quota:** each user may generate at most **3 full workout plans per 7 days**. Round 3 uses exactly 3 scenarios per user, so **reset the workout quota of all five users before starting** (section 2). Never re-run a scenario that returned HTTP 201.
- A failed generation (HTTP 502/5xx) does **not** consume quota: retry that scenario **once** after 20 s; if it fails twice, record both failures and continue.
- HTTP 429 (`RATE_LIMIT_EXCEEDED`) → record it and skip the remaining scenarios of that user.
- Order inside a user: scenario A → B → C. Each scenario = `PUT /workout-profile` then `POST /workout-plans/generate`. Each new generation archives the previous active plan (expected).
- Run users **sequentially** (AI calls take 10-40 s each); no parallel calls.
- Preserve the previous results: copy the current `text.txt` (Round 2) to `/mnt/D/projects/mine/fitSho/text_run2_2026-10-08.txt` (never delete or overwrite an existing backup; `text_backup_2026-10-08.txt` and `text_run1_2026-10-08.txt` also exist and must stay).

## 2. Prerequisites (stop if any step fails)

```bash
BASE=http://localhost:3000
curl -s $BASE/health      # expect {"status":"UP",... "database":"UP"}
```

0. **Owner action (ask the owner, do not run it yourself):** the local database should have the migration `20261005120000_remove_elite_level` applied (`npx prisma migrate deploy`, ideally after a `pg_dump`). It is not required for the tests: the code is now safe either way. Record in the run log whether the owner confirmed it (`migration: applied` / `not applied`).
1. The server runs with `NODE_ENV=development` and was restarted after the latest commit (check `git log --oneline -1` shows the commit named in the title; if the running server is older, ask the owner to restart it); OTP verification accepts the fixed code **`123456`**. If verify returns `INVALID_OTP`, stop and report.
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

## 5. Round 3 scenarios (15 = 3 per user)

Common fields not repeated: `medicalConditions: []`, `injuryNotes: null`, `painLevel: 0`, `injuryAreas: []`, `equipment: []` (gym = all gym equipment), `secondaryGoal: null` unless listed. All bodies were checked against the config rules (style level/day ranges, goal ↔ discipline compatibility, ≤ 2 disciplines, ≤ 2 injury areas, `painLevel` 0 when no injury area).

"Retest" = failed or weak in Round 2; "New" = not covered in Rounds 1-2.

| ID | User | Title | `PUT /api/v1/workout-profile` body | What it verifies |
|---|---|---|---|---|
| R3-U1-A | 09999999919 | Retest: PHUL, 4 d, 75 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"phul"},"primaryGoal":"muscle_gain","secondaryGoal":"strength","level":"advanced","daysPerWeek":4,"sessionMinutes":75,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Sessions are Power Upper, Power Lower, Hypertrophy Upper, Hypertrophy Lower; **lower days contain no chest/back/shoulder/arm exercise**, upper days no leg exercise; power days 4-6 reps with 120-180 s rests, hypertrophy days 8-15 reps |
| R3-U1-B | 09999999919 | New: upper/lower, 3 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"upper_lower"},"primaryGoal":"muscle_gain","secondaryGoal":null,"level":"intermediate","daysPerWeek":3,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Odd day count: upper/lower/upper cycle, distinct titles, compounds may repeat on the two upper days but no clone |
| R3-U1-C | 09999999919 | New: bro split 6 d, 45 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"bro_split"},"primaryGoal":"muscle_gain","secondaryGoal":null,"level":"advanced","daysPerWeek":6,"sessionMinutes":45,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | 6-day split on a short budget (4-5 mains per session), no repeated main exercise in the week, time fill ≥ 70% |
| R3-U2-A | 09999999929 | Retest: beginner yoga, 3 d, 60 min | `{"disciplines":["flexibility"],"styles":{"flexibility":"yoga_basic"},"primaryGoal":"flexibility","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":60,"location":"home","equipment":["mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | **Must return 201** (Round 2: 502). ~13 poses × 3 rounds of 45 s, time fill ≥ 75%, repeated poses allowed across sessions |
| R3-U2-B | 09999999929 | Retest: beginner full body at home, 3 d, 45 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"full_body"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":45,"location":"home","equipment":["dumbbell","bench","resistance_band"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | **No advanced-only exercise for a beginner** (e.g. `nordic_hamstring_curl`, `muscle_up`, `pistol_squat`, `depth_jump`, `weighted_pull_up`); only dumbbell/bench/band/bodyweight equipment |
| R3-U2-C | 09999999929 | New: pilates only, 3 d, 45 min | `{"disciplines":["flexibility"],"styles":{"flexibility":"pilates_basic"},"primaryGoal":"general_fitness","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":3,"sessionMinutes":45,"location":"home","equipment":["mat"],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Single-discipline pilates: reps-based items (3 × 10-12), ~9-11 movements, time fill ≥ 75% |
| R3-U3-A | 09999999939 | Retest: walking progression, 3 d, 30 min | `{"disciplines":["cardio"],"styles":{"cardio":"walking_progression"},"primaryGoal":"general_fitness","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":30,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":["hypertension"],"injuryNotes":null,"painLevel":0}` | Still 3 unique titles and rotating accessories; time ≤ 115% of 30 min (Round 2: 110-113%) |
| R3-U3-B | 09999999939 | New: stretching + LISS, 4 d, 60 min | `{"disciplines":["flexibility","cardio"],"styles":{"flexibility":"stretching","cardio":"liss"},"primaryGoal":"general_fitness","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":4,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":["hypertension"],"injuryNotes":null,"painLevel":0}` | Stretching flow (~14 stretches) and LISS blocks in one week, two different cardio modalities, titles per theme |
| R3-U3-C | 09999999939 | New: neck posture + yoga, 3 d, 45 min | `{"disciplines":["corrective","flexibility"],"styles":{"corrective":"neck_posture","flexibility":"yoga_basic"},"primaryGoal":"posture_correction","secondaryGoal":"flexibility","level":"beginner","daysPerWeek":3,"sessionMinutes":45,"location":"gym","equipment":[],"injuryAreas":["neck_disc"],"medicalConditions":[],"injuryNotes":"درد گردن هنگام کار طولانی با کامپیوتر","painLevel":2}` | Neck-posture region template (deep neck flexors, scapular, thoracic) with no loaded neck movements; yoga poses without neck-contraindicated poses |
| R3-U4-A | 09999999949 | Retest: strength 5x5, 3 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"strength_5x5"},"primaryGoal":"strength","secondaryGoal":null,"level":"intermediate","daysPerWeek":3,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | 3 lifts at 5×5 with **120 s** rests + abs, total 50-63 minutes (Round 2: 65-66) |
| R3-U4-B | 09999999949 | New: beginner 5x5, 2 d, 45 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"strength_5x5"},"primaryGoal":"strength","secondaryGoal":null,"level":"beginner","daysPerWeek":2,"sessionMinutes":45,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Short budget: 2 lifts at 5×5 + abs, A/B alternation over 2 days |
| R3-U4-C | 09999999949 | New: Couch-to-5K only, 3 d, 40 min | `{"disciplines":["cardio"],"styles":{"cardio":"couch_to_5k"},"primaryGoal":"endurance","secondaryGoal":null,"level":"beginner","daysPerWeek":3,"sessionMinutes":40,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Single-discipline run/walk intervals on every session, different second block modality, accessories rotating |
| R3-U5-A | 09999999959 | Retest: upper/lower with shoulder+wrist injury, 4 d, 60 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"upper_lower"},"primaryGoal":"muscle_gain","secondaryGoal":"strength","level":"intermediate","daysPerWeek":4,"sessionMinutes":60,"location":"gym","equipment":[],"injuryAreas":["shoulder","wrist"],"medicalConditions":[],"injuryNotes":"درد خفیف شانه راست هنگام پرس بالای سر","painLevel":3}` | **Upper days contain only upper-body exercises and lower days only lower-body/core** (Round 2 had a hip thrust and a leg raise on upper days); nothing contraindicated for shoulder/wrist |
| R3-U5-B | 09999999959 | New: kyphosis + pilates, 4 d, 45 min | `{"disciplines":["corrective","flexibility"],"styles":{"corrective":"kyphosis_lordosis","flexibility":"pilates_basic"},"primaryGoal":"posture_correction","secondaryGoal":"flexibility","level":"intermediate","daysPerWeek":4,"sessionMinutes":45,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | Kyphosis/lordosis region routine (upper back, core, hips) alternating with a pilates flow |
| R3-U5-C | 09999999959 | New: PPL 3 d, 90 min | `{"disciplines":["bodybuilding"],"styles":{"bodybuilding":"push_pull_legs"},"primaryGoal":"muscle_gain","secondaryGoal":null,"level":"advanced","daysPerWeek":3,"sessionMinutes":90,"location":"gym","equipment":[],"injuryAreas":[],"medicalConditions":[],"injuryNotes":null,"painLevel":0}` | One push, one pull, one legs session at 90 minutes: 8-10 mains each, time fill ≥ 80% (Round 1 bro split reached 96-98%) |

Scenario letters inside a user are the execution order (A → B → C). Scenario IDs in the section headers must use the `R3-` prefix.

## 6. Execution procedure

1. Do the prerequisites of section 2 (health, **quota reset**, backup copy of the old `text.txt`).
2. Create a new `text.txt` that starts with the header (see section 7). Then for each user U1…U5 in order:
   1. `token=$(login <mobile> e2e-device-<nn>)`; if empty → record the failure and continue with the next user. Do **not** write the login response anywhere.
   2. For scenarios A, B, C: write the scenario header, `call PUT /api/v1/workout-profile <body> <token>` (status only), then `call POST /api/v1/workout-plans/generate <token> "" full` (full response is recorded).
   3. If a generate call returns ≥ 500, wait 20 s and retry it **once**; record both attempts (the second one in full).
3. Section header format (use exactly this so the owner's scripts can split the file):

```
================================================================================
USER 09999999919 (U1) | SCENARIO A | R3-U1-A Retest: PHUL, 4 d, 75 min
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
- Any data of Rounds 1-2 (they stay in `text_run1_2026-10-08.txt` and `text_run2_2026-10-08.txt`), server dev prompt logs, stack traces, or your own commentary inside the JSON blocks.

## 8. Acceptance checklist for the run itself

- [ ] Quota reset done for the 5 users (log "done"); old results backed up as `text_run1_2026-10-08.txt`
- [ ] 15 scenarios attempted; every 201 generate response stored in full; failures stored with status and full body
- [ ] `R3-U2-A` (beginner yoga) returned 201 (or its 502 message is recorded in full)
- [ ] No scenario with a 201 was repeated; `remaining_full_generations` goes 2 → 1 → 0 per user that succeeded three times
- [ ] `text.txt` contains none of the "do NOT write" items (expect roughly 150-250 KB); the Round 2 file is preserved as `text_run2_2026-10-08.txt`
- [ ] No source files or database rows were modified by hand; no credentials appear in any file

## 9. What the owner will review afterwards (context only)

PHUL day separation and prescriptions, no advanced-only exercises for beginners, upper/lower body-region purity under injury filters, beginner yoga and pilates flow sizes (time fill ≥ 75%), single-discipline Couch-to-5K intervals, 5x5 timing (45/60/90 min), 6-day and 90-minute splits, neck-posture and kyphosis region templates, stretching + LISS combination, short-session overshoot (walking 30 min), unique titles, home-equipment correctness, caution-mode safety, and the retry/fallback messages of any 502.
