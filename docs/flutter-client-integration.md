# Flutter Client Integration

Guide for integrating the FitSho backend with the Flutter app. Base URL: `http://localhost:3000` (or your deployed host), configurable via `PORT` on the server.

## Response envelope

```json
{ "success": true, "data": { } }
```

Errors:

```json
{ "success": false, "message": "Human-readable error message" }
```

Some errors include a machine-readable `code` (see [Error codes](#error-codes-branch-on-code)) that the client should branch on instead of parsing `message`.

Auth endpoints (`otp/verify`, `refresh`) return tokens at the top level, without the `success` wrapper.

## App version gate (call before login)

`GET /api/v1/app-config` — no auth required. Call it once on app startup (splash screen), before showing login/home.

```json
{
  "success": true,
  "data": {
    "latestVersion": "1.0.0",
    "minSupportedVersion": "1.0.0",
    "forceUpdate": false,
    "updateUrl": "https://cafebazaar.ir/app/com.fitsho.app"
  }
}
```

Compare against the installed app's version (e.g. via `package_info_plus`), using semver comparison:

- `forceUpdate == true` **or** installed version `< minSupportedVersion` → show a **non-dismissible** dialog: "Update required", with a button opening `updateUrl`. Do not let the user proceed past this screen.
- installed version `>= minSupportedVersion` and `< latestVersion` → show a **dismissible** "update available" banner/dialog, then continue to login/home as normal.
- installed version `>= latestVersion` → no dialog.
- If the request fails (offline, server down), don't block the user — treat it the same as "no update needed" and proceed; retry silently on the next app open.

## Auth flow

1. `POST /api/v1/auth/otp/request` with `{ mobileNumber, deviceId }` (Iranian format `09XXXXXXXXX`).
2. `POST /api/v1/auth/otp/verify` with `{ mobileNumber, otpCode, deviceId }` → `{ accessToken, refreshToken, user }`.
3. Store both tokens. Send `Authorization: Bearer <accessToken>` on every authenticated request.
4. On `401`, call `POST /api/v1/auth/refresh` with `{ refreshToken, deviceId }` → `{ accessToken }`, then retry the original request once.
5. **Single-session policy**: a new successful login on any device invalidates all previous sessions for that user — a stale token starts returning `401` immediately.
6. `POST /api/v1/auth/logout` (requires `Authorization`) invalidates the current device's session.

## Bootstrap after login

Call `GET /api/v1/auth/me` after OTP verify. Response includes `dietProfileOptions` for building onboarding pickers:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "mobileNumber": "09123456789",
    "name": null,
    "dietProfileOptions": {
      "genders": [{ "id": "male", "label": "مرد" }],
      "goals": [{ "id": "weight_loss", "label": "کاهش وزن" }],
      "activityLevels": [{ "id": "moderate", "label": "فعالیت متوسط" }],
      "dietaryPreferences": [
        { "id": "vegan", "label": "وگان", "isAvailable": true }
      ]
    }
  }
}
```

- Use `id` as the API value, `label` for UI text.
- If `isAvailable` is `false` on a dietary preference, show it locked/disabled (Pro tier — not yet enforced server-side beyond this flag).

## Update profile / delete account

`PATCH /api/v1/auth/me` with `{ "name": "..." }` updates the display name.

`DELETE /api/v1/auth/me` (requires `Authorization`) permanently deletes the user and all related data (sessions, diet profile, diet plans, meal logs, FCM tokens, supplements) via cascading delete. There is no undo.

```json
{ "success": true, "message": "Account deleted successfully" }
```

After a successful response, discard the local access/refresh tokens and any cached user/session state, and navigate to the login/onboarding screen — the tokens are invalidated server-side (401 on next use) since the session row is deleted along with the user.

## Error codes (branch on `code`)

| HTTP | code | When |
|------|------|------|
| 400 | — | Validation (missing/invalid field) |
| 400 | `INVALID_OTP` | Wrong OTP on `/api/v1/auth/otp/verify` |
| 400 | `OTP_EXPIRED` | OTP missing/expired on `/api/v1/auth/otp/verify` |
| 401 | — | Missing/invalid/expired token, or session invalidated by a newer login |
| 404 | — | Resource not found (diet profile, diet plan, supplement, ...) |
| 409 | — | Duplicate resource |
| 422 | `NON_PERSIAN_TEXT` | Latin letters in a Persian text field (`job`, `goalNotes`, `allergiesNotes`, `exerciseType`, supplement `dosageNote`/`name`) |
| 429 | `RATE_LIMIT_EXCEEDED` | Full plan generation limit (3/week) or meal swap limit (5/day) exceeded |
| 502 | — | AI provider failure while generating a diet plan or swapping a meal |

Example:

```json
{
  "success": false,
  "message": "فقط حروف فارسی مجاز است. عدد فارسی یا انگلیسی مشکلی ندارد.",
  "code": "NON_PERSIAN_TEXT"
}
```

## Persian input on client

The backend rejects Latin letters in free-text fields (`job`, `goalNotes`, `allergiesNotes`, `exerciseType`, supplement `name`/`dosageNote`). Recommended Flutter input formatter:

- Allow Persian/Arabic letters, Persian/ASCII digits, spaces, and common punctuation.
- Reject Latin letters client-side before submit to avoid a round-trip `422`.
- `goal`, `activityLevel`, `gender`, and `dietaryPreferences` ids are English slugs from `dietProfileOptions` — send as-is, do not transliterate.

## Emulator networking

- Physical device on same LAN: use host machine IP + `PORT`.
- Android emulator: `adb reverse tcp:3000 tcp:3000` then `http://127.0.0.1:3000`.
- Genymotion: often `http://10.0.3.2:3000`.

## My Diet ("رژیم من") module

The primary feature: personalized weekly diet plans, meal tracking, and supplements.

### Flow

1. On first open: show onboarding form → `PUT /api/v1/diet-profile`.
2. Load options from `GET /api/v1/diet-profile/options` (genders, goals, activityLevels, dietaryPreferences) — same shape as `dietProfileOptions` from `/me`.
3. Generate plan → `POST /api/v1/diet-plans/generate` (requires a saved diet profile).
4. Show weekly plan from `GET /api/v1/diet-plans` (active plan).
5. If `PUT /api/v1/diet-profile` responds with `shouldRegeneratePlan: true` (weight, goal, or activity level changed), prompt the user to regenerate the plan.
6. Let user set meal times → `PUT /api/v1/diet-profile/meal-slots`.
7. Register FCM token after notification permission → `POST /api/v1/notifications/tokens`.
8. Manage supplements → `GET/POST/PATCH/DELETE /api/v1/supplements`.
9. Show last eaten meal on home → `GET /api/v1/meal-logs/last`; today's log → `GET /api/v1/meal-logs/today`; compliance stats → `GET /api/v1/meal-logs/stats`.
10. Mark meal as eaten → `POST /api/v1/meal-logs` with `{ slot, day }` (optionally `title` to override the plan's title).
11. Browse past plans → `GET /api/v1/diet-plans/history?page=1&limit=10`; remove one → `DELETE /api/v1/diet-plans/:id`.

### Diet profile — `PUT /api/v1/diet-profile`

| Field | Type | Required |
|-------|------|----------|
| `age` | int (10–120) | yes |
| `heightCm` | int (100–250) | yes |
| `weightKg` | number (30–300) | yes |
| `gender` | `"male"` \| `"female"` | yes |
| `goal` | slug from options | yes |
| `activityLevel` | slug from options | yes |
| `doesExercise` | boolean | yes |
| `job` | string (Persian) | no |
| `goalNotes` | string (Persian) | no |
| `exerciseType` | string (Persian) | if `doesExercise` |
| `exerciseDaysPerWeek` | int 1–7 | if `doesExercise` |
| `dietaryPreferences` | string[] (ids from options) | no |
| `allergiesNotes` | string (Persian) | no |

Response includes computed `bmi`, `dailyCalorieTarget`, and a `shouldRegeneratePlan` boolean (see step 5 above).

### Meal slots — `PUT /api/v1/diet-profile/meal-slots`

Body: `{ "mealSlots": { ... } }` with all 5 fixed keys required: `breakfast`, `morning_snack`, `lunch`, `afternoon_snack`, `dinner`.

Each: `{ "enabled": true, "time": "08:00" }` (`HH:mm`, evaluated in `Asia/Tehran` on the server). At least one slot must be enabled.

### Weekly plan response

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "status": "active",
    "dailyCalorieTarget": 2000,
    "days": [
      {
        "day": "saturday",
        "meals": {
          "breakfast": {
            "title": "املت سبزیجات",
            "description": "...",
            "ingredients": [{ "name": "تخم‌مرغ", "amount": "۲ عدد" }],
            "calories": 350,
            "proteinG": 20,
            "carbsG": 10,
            "fatG": 15
          },
          "morning_snack": null,
          "lunch": { "...": "..." },
          "afternoon_snack": null,
          "dinner": { "...": "..." }
        }
      }
    ],
    "createdAt": "2026-01-01T00:00:00.000Z"
  }
}
```

Day keys: `saturday` … `friday` (English, in that order). Disabled meal slots are `null`. UI labels are in Persian; the client owns the day/slot → Persian label mapping.

Regenerating (`POST /api/v1/diet-plans/generate` again) archives the previous active plan and creates a new one — history is preserved via `GET /api/v1/diet-plans/history`.

**Rate limiting & Generation behavior**: The generate response includes `remaining_full_generations` (0–3). Users are limited to **3 full regenerations per 7-day rolling window**. When the limit is exceeded the server returns HTTP **429** with `code: "RATE_LIMIT_EXCEEDED"`.
- **Contract Stability**: No changes have been made to the API request or response shape.
- **Generation Latency & Retry**: Server-side validation automatically enforces calorie limits (±5% of target), protein ranges, and variety rules. If validation fails, the backend triggers an automatic single retry with feedback to the AI. Consequently, generation requests can occasionally take up to 2× longer (~30–60s). Keep a client-side network timeout of at least 60–90 seconds and an active loading state.
- **Quota Safety**: The generation quota is checked before the AI call, but deducted **only after a valid plan is successfully saved** in the database. If an AI call or validation fails (HTTP 502/500), the user's quota is **not** consumed.
- Display `remaining_full_generations` below the generate button: `"X بار تا پایان هفته"`.
- When `remaining_full_generations == 0`, disable the button and show a tooltip with the reason.
- On 429, show a non-dismissible dialog with `data.message` from the response body.

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "status": "active",
    "dailyCalorieTarget": 2000,
    "days": [ "..." ],
    "createdAt": "2026-01-01T00:00:00.000Z",
    "remaining_full_generations": 2
  }
}
```

### Meal swap — `POST /api/v1/diet-plans/swap-meal`

Ask the AI to replace a single meal with a nutritionally equivalent alternative. Pass the target meal's exact macros from the active plan:

```json
{
  "calories": 450,
  "proteinG": 35,
  "carbsG": 40,
  "fatG": 12
}
```

Response:

```json
{
  "success": true,
  "data": {
    "meal": {
      "title": "جوجه کباب با برنج",
      "description": "...",
      "ingredients": [
        { "name": "مرغ", "amount": 150, "unit": "گرم" },
        { "name": "برنج پخته", "amount": 200, "unit": "گرم" }
      ],
      "calories": 450,
      "proteinG": 35,
      "carbsG": 40,
      "fatG": 12
    },
    "remaining_meal_swaps": 3
  }
}
```

**Rate limiting**: **5 swaps per day** (resets at midnight Tehran time). On limit exceeded → HTTP **429** `RATE_LIMIT_EXCEEDED`. Client guidance:
- Show a swap icon button on each meal card.
- On success: replace that meal in local state (no need to refetch the full plan). Show `"X بار جایگزینی امروز باقی مانده"`.
- On 429: show a SnackBar with `data.message`.
- On 502 or network error: show a retry option.

### Meal logs

- `POST /api/v1/meal-logs` with `{ "slot": "breakfast", "day": "saturday" }` — requires an active plan; the meal title is pulled from the plan unless you pass an explicit `title`.
- `GET /api/v1/meal-logs/last` — most recently logged meal.
- `GET /api/v1/meal-logs/today` — all meals logged today.
- `GET /api/v1/meal-logs/stats` → `{ complianceRate, totalPlanned, totalConsumed }` for the current week against the active plan.

### FCM token — `POST /api/v1/notifications/tokens`

```json
{ "token": "fcm-device-token", "deviceId": "uuid", "platform": "android" }
```

Unregister on logout / token refresh: `DELETE /api/v1/notifications/tokens/:token`.

Push notifications are handled via Firebase Cloud Messaging for general alerts. Reminders for meals and supplements are managed locally on the device by the Flutter app.

### Supplements — `POST /api/v1/supplements`

A supplement needs **either** its own `times` **or** a `linkedMealSlot` — at least one is required.

Independent schedule (specific times):

```json
{
  "name": "ویتامین D",
  "dosageNote": "یک عدد بعد از صبحانه",
  "times": ["08:00", "20:00"],
  "isActive": true
}
```

Linked to a meal slot:

```json
{
  "name": "کراتین",
  "dosageNote": "۵ گرم",
  "times": [],
  "linkedMealSlot": "lunch",
  "isActive": true
}
```

`times` may be `[]` or omitted when `linkedMealSlot` is set; `linkedMealSlot` must be one of the 5 meal slot keys when present. `PATCH /api/v1/supplements/:id` accepts a partial body of the same shape (e.g. `{ "isActive": false }` to deactivate without deleting).

### Firebase setup (Flutter side)

1. Create a Firebase project, add Android/iOS apps.
2. Enable Cloud Messaging.
3. Request notification permission on My Diet's first visit.
4. Send the token to the backend after login (`POST /api/v1/notifications/tokens`).
5. Handle foreground/background notification taps, routing by `data.type`.

Backend env required for push to work: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.

## Workout Plan ("تمرین") module

AI-generated workout plans (N sessions per week, no weekday binding) with safety screening, custom equipment/location filters, exercise catalog, and exercise swapping.

### Flow
1. Load options: `GET /api/v1/workout-profile/options` (disciplines, styles, goals, levels, locations, equipment, injuryAreas, medicalConditions).
2. Save profile: `PUT /api/v1/workout-profile` (precondition: DietProfile must exist).
3. Get current profile: `GET /api/v1/workout-profile`.
4. Generate AI workout plan: `POST /api/v1/workout-plans/generate`.
5. Get active workout plan: `GET /api/v1/workout-plans`.
6. Swap exercise: `POST /api/v1/workout-plans/:id/swap-exercise` with `{ "sessionId": "session_1", "itemId": "uuid" }`.
7. View history: `GET /api/v1/workout-plans/history?page=1&limit=10`.
8. Delete plan: `DELETE /api/v1/workout-plans/:id`.

### Key Contract Rules (Revision 3)
- **Levels**: Exactly three levels: `beginner` (مبتدی), `intermediate` (متوسط), `advanced` (پیشرفته). `elite` is no longer supported.
- **Styles**: Each style in `styles` includes `minDays`, `maxDays`, and `recommendedDays` (`minDays <= recommendedDays <= maxDays`). The Flutter UI should allow any integer in `minDays..maxDays` and pre-select `recommendedDays`.
- **Session Minutes**: Suggestion chips (`[20, 30, 45, 60, 75, 90]`) with bounds `minSessionMinutes: 10` and `maxSessionMinutes: 180`. Any integer in `10..180` is valid.
- **Injuries**: `injuryAreas` (max 2 body areas) and `medicalConditions` (conditions requiring physician referral or special precautions) are separate lists.
- **Goals**: `primaryGoal` is required. Optional `secondaryGoal` must differ from primary. Both must be compatible with selected disciplines.

### Options Response Example (`GET /api/v1/workout-profile/options`)
```json
{
  "success": true,
  "data": {
    "disciplines": [
      { "id": "bodybuilding", "label": "بدنسازی", "description": "..." }
    ],
    "styles": [
      {
        "id": "full_body",
        "disciplineId": "bodybuilding",
        "label": "فول بادی (Full Body)",
        "minDays": 2,
        "maxDays": 4,
        "recommendedDays": 3,
        "levels": ["beginner", "intermediate"]
      }
    ],
    "goals": [
      { "id": "muscle_gain", "label": "عضله‌سازی و افزایش حجم", "compatibleDisciplines": ["bodybuilding", "fitness"] }
    ],
    "levels": [
      { "id": "beginner", "label": "مبتدی", "description": "کمتر از ۶ ماه سابقه" },
      { "id": "intermediate", "label": "متوسط", "description": "۶ ماه تا ۲ سال سابقه" },
      { "id": "advanced", "label": "پیشرفته", "description": "بیش از ۲ سال سابقه" }
    ],
    "minSessionMinutes": 10,
    "maxSessionMinutes": 180,
    "sessionMinutes": [20, 30, 45, 60, 75, 90],
    "locations": [
      { "id": "gym", "label": "باشگاه ورزشی" },
      { "id": "home", "label": "خانه" }
    ],
    "equipment": [
      { "id": "none", "label": "وزن بدن (بدون ابزار)" }
    ],
    "injuryAreas": [
      { "id": "knee", "label": "آسیب مفصل زانو" }
    ],
    "medicalConditions": [
      { "id": "heart_condition", "label": "بیماری‌های قلبی عروقی", "requiresReferral": true }
    ]
  }
}
```

### Error Codes for Workout Feature

| HTTP | code | When |
|------|------|------|
| 400 | — | Missing DietProfile or WorkoutProfile / invalid payload |
| 422 | `MEDICAL_REFERRAL_REQUIRED` | Pain level >= 7 or referral condition selected |
| 422 | `NO_ALTERNATIVE_EXERCISE` | No candidate exercise found for swap |
| 429 | `RATE_LIMIT_EXCEEDED` | 3 full generations / 7 days or 5 swaps / Tehran day exceeded |
| 502 | — | AI provider failure or invalid AI output |

### Operations & Deployment Note
- **Deployment Sequence**: The backend must be deployed **before** the new Flutter release is published.
- **Database Migrations**: Deploying the backend container runs `npx prisma migrate deploy` automatically, which applies the `20261005120000_remove_elite_level` migration.

