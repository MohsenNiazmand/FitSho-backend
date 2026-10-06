# FitSho Backend

FitSho is a REST API backend for a personal nutrition & health app. Users authenticate with a mobile OTP, build a `DietProfile` (BMI/TDEE-driven), generate AI-powered weekly diet and workout plans, log meals for compliance stats, and track supplements.

The project follows **Clean Architecture** with **TDD** (Test-Driven Development).

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Data Models](#data-models)
- [Features](#features)
- [API Reference](#api-reference)
- [Authentication Flow](#authentication-flow)
- [AI Diet Plan Generation](#ai-diet-plan-generation)
- [Push Notifications](#push-notifications)
- [API Versioning & App Update Gate](#api-versioning--app-update-gate)
- [Environment Variables](#environment-variables)
- [Setup](#setup)
- [Testing](#testing)
- [Error Handling](#error-handling)
- [Development Conventions](#development-conventions)

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js (LTS), ES Modules (`"type": "module"`) |
| HTTP Framework | Express 5 |
| Database | PostgreSQL 15 |
| ORM | Prisma 6 |
| Cache / OTP | Redis 7 |
| Authentication | JWT (`jsonwebtoken`) + bcryptjs |
| AI | OpenAI-compatible chat-completions API (default: DeepSeek) |
| Push Notifications | Firebase Admin (FCM) |
| HTTP Client | Axios |
| Security | Helmet, CORS, compression |
| Testing | Jest 30 + Supertest |
| Dev Tools | Nodemon, ESLint, Prettier |

Infrastructure is containerized via **Docker Compose** (PostgreSQL + Redis).

---

## Architecture

The codebase is organized into four layers with strict dependency direction: **interfaces → application → domain ← infrastructure**.

```
┌─────────────────────────────────────────────────────────────┐
│  interfaces/http                                            │
│  Routes, Controllers, Middlewares, Express app              │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  application                                                │
│  Use Cases, Services, Port interfaces (IDietPlanGenerator…) │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  domain                                                     │
│  AppError hierarchy (ValidationError, NotFoundError, …)     │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  infrastructure                                             │
│  Prisma repositories, Redis OTP, AI clients, FCM            │
└─────────────────────────────────────────────────────────────┘
```

### Layer Responsibilities

| Layer | Path | Responsibility |
|-------|------|----------------|
| **Domain** | `src/domain/` | Shared error types and enterprise rules |
| **Application** | `src/application/` | Business logic: use cases, services, repository/generator ports |
| **Infrastructure** | `src/infrastructure/` | External adapters: Prisma, Redis, JWT, AI HTTP client, FCM |
| **Interfaces** | `src/interfaces/http/` | HTTP entry point: routes, controllers, middlewares |

### Key Design Patterns

- **Ports & Adapters**: `IDietPlanGenerator`, `IDietPlanRepository` define contracts; infrastructure provides implementations.
- **Use Cases**: Single-purpose classes (`GenerateWeeklyDietPlanUseCase`, `UpdateDietProfileUseCase`, etc.) encapsulate one operation each.
- **Factory**: `createDietPlanGenerator()` wires the AI client from environment config.
- **Centralized Error Handling**: `errorHandler` middleware maps `AppError` subclasses to HTTP status codes.

---

## Project Structure

```
fitsho-backend/
├── prisma/
│   ├── schema.prisma          # Database schema (User, DietProfile, WorkoutProfile, DietPlan, WorkoutPlan, MealLog, Supplement, FcmToken, Session)
│   └── migrations/            # Prisma migration history
├── src/
│   ├── domain/
│   │   └── errors/
│   │       └── AppError.js    # ValidationError, UnauthorizedError, NotFoundError, ConflictError, ExternalServiceError, NonPersianTextError, MedicalReferralRequiredError, NoAlternativeExerciseError
│   ├── application/
│   │   ├── auth/
│   │   │   └── AuthService.js               # OTP request/verify, token refresh, logout
│   │   ├── user/
│   │   │   ├── UpdateProfileUseCase.js       # Update user display name
│   │   │   └── DeleteAccountUseCase.js       # Cascading account deletion + usage quota persistence
│   │   ├── shared/
│   │   │   └── PersianTextGuard.js           # Rejects Latin letters in user text fields
│   │   ├── dietProfile/
│   │   ├── dietPlan/
│   │   ├── workout/                          # Workout options, catalog, filter, profiles & AI plans
│   │   │   ├── workoutOptionsConfig.js
│   │   │   ├── exerciseCatalog.js            # ~150 static exercises
│   │   │   ├── exerciseFilter.js             # Catalog filtering by location, level, equipment, injuries
│   │   │   ├── WorkoutOptionsService.js
│   │   │   ├── WorkoutProfileUseCases.js
│   │   │   ├── WorkoutPlanPromptBuilder.js
│   │   │   ├── workoutPlanValidator.js
│   │   │   ├── GenerateWeeklyWorkoutPlanUseCase.js
│   │   │   └── SwapExerciseUseCase.js
│   │   ├── mealLog/                          # Log meals, compliance stats
│   │   ├── supplement/
│   │   │   └── SupplementService.js
│   │   └── notifications/                    # FCM token registration
│   ├── infrastructure/
│   │   ├── ai/
│   │   │   ├── aiConfig.js                   # Reads AI_* env vars
│   │   │   ├── DietPlanAiClient.js           # Chat-completions client for weekly diet plan generation
│   │   │   ├── WorkoutPlanAiClient.js        # Chat-completions client for weekly workout plan generation
│   │   │   ├── dietPlanGeneratorFactory.js
│   │   │   └── workoutPlanGeneratorFactory.js
│   │   ├── auth/
│   │   │   └── TokenService.js               # JWT access/refresh token lifecycle
│   │   ├── database/
│   │   │   ├── prisma.js
│   │   │   ├── UserRepository.js
│   │   │   ├── SessionRepository.js
│   │   │   ├── DietProfileRepository.js
│   │   │   ├── WorkoutProfileRepository.js
│   │   │   ├── DietPlanRepository.js
│   │   │   ├── WorkoutPlanRepository.js
│   │   │   ├── MealLogRepository.js
│   │   │   └── SupplementRepository.js
│   │   ├── notifications/                    # Firebase Admin (FCM) client
│   │   └── redis/
│   │       ├── client.js
│   │       └── OtpRepository.js              # OTP + deviceId storage
│   └── interfaces/http/
│       ├── app.js             # Express setup (helmet, cors, morgan, routes)
│       ├── server.js          # Entry point, reads PORT from env
│       ├── controllers/       # authController, appConfigController, dietProfileController, dietPlanController, mealLogController, supplementController, notificationController
│       ├── middlewares/
│       │   ├── auth.middleware.js
│       │   └── errorHandler.js
│       └── routes/
│           ├── index.js       # Route aggregator — mounts everything under /api/v1 (except /health)
│           ├── health.js
│           ├── appConfig.js
│           ├── auth.js
│           ├── dietProfile.js
│           ├── dietPlans.js
│           ├── mealLogs.js
│           ├── supplements.js
│           └── notifications.js
├── docs/
├── tests/
│   ├── setup.js               # Sets JWT_SECRET for test runs
│   ├── health.test.js
│   ├── integration/           # End-to-end API tests (auth, dietProfile, dietPlan, mealLog, supplement, notifications)
│   └── unit/                  # Isolated tests (use cases, services, AI config, prompt builder)
├── .env.example
├── docker-compose.yml
├── jest.config.js
└── package.json
```

---

## Data Models

Defined in `prisma/schema.prisma`:

### User
| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | Primary key |
| `mobile` | String | Unique, Iranian format `09XXXXXXXXX` |
| `name` | String? | Optional display name |
| `createdAt` / `updatedAt` | DateTime | Auto-managed |

Relations: `sessions`, `dietProfile` (1:1), `dietPlans`, `mealLogs`, `fcmTokens`, `supplements` (1:N).

### DietProfile
| Field | Type | Notes |
|-------|------|-------|
| `userId` | UUID | Unique FK → User |
| `age`, `heightCm`, `weightKg`, `gender` | — | Used for BMI / calorie target computation |
| `goal`, `goalNotes` | — | `weight_loss`, `weight_gain`, `muscle_gain`, `maintenance`, `fitness` |
| `activityLevel` | — | Feeds TDEE calculation |
| `doesExercise`, `exerciseType`, `exerciseDaysPerWeek` | — | Optional exercise profile |
| `dietaryPreferences` | String[] | e.g. `vegan`, `keto` |
| `allergiesNotes` | String? | Free-text allergies/restrictions |
| `mealSlots` | JSON | Per-slot enabled flag + preferred meal time |
| `bmi`, `dailyCalorieTarget` | — | Computed and cached |

### DietPlan
| Field | Type | Notes |
|-------|------|-------|
| `userId` | UUID | FK → User |
| `status` | String | `active` by default |
| `dailyCalorieTarget` | Int? | Snapshot from the profile at generation time |
| `days` | JSON | `[{ day, meals: { breakfast, morning_snack, lunch, afternoon_snack, dinner } }]`, 7 days |

### MealLog
| Field | Type | Notes |
|-------|------|-------|
| `userId` | UUID | FK → User |
| `slot`, `day`, `title` | — | Which planned meal was consumed |
| `consumedAt` | DateTime | Timestamp of consumption |

### Supplement
| Field | Type | Notes |
|-------|------|-------|
| `userId` | UUID | FK → User |
| `name`, `dosageNote` | — | Persian text, guarded against Latin letters |
| `times` | JSON | Consumption times (HH:mm) |
| `linkedMealSlot` | String? | Associated meal slot |
| `isActive` | Boolean | Soft on/off toggle |

### FcmToken
| Field | Type | Notes |
|-------|------|-------|
| `userId` | UUID | FK → User |
| `token` | String | Unique device push token |
| `deviceId`, `platform` | — | Device metadata |

### Session
Single-session policy: on each successful OTP verification, all existing sessions for that user are deleted before creating a new one.

---

## Features

### 1. Health Check
- `GET /health` — Probes PostgreSQL and Redis.

### 2. Authentication (OTP + JWT)
- Iranian mobile OTP via **SMS.ir**, JWT access/refresh tokens, single active session per user.
- `GET /api/v1/auth/me` returns the profile plus `dietProfileOptions` (genders, goals, activity levels, dietary preferences) for building onboarding pickers.

### 3. DietProfile — BMI / TDEE
- `PUT /api/v1/diet-profile` computes and stores `bmi` and `dailyCalorieTarget` from age/height/weight/gender/activity/goal.
- `PUT /api/v1/diet-profile/meal-slots` toggles which meal slots are active and their preferred meal times.

### 4. DietPlan — AI Weekly Generation
- `POST /api/v1/diet-plans/generate` builds a Persian prompt strictly from the user's `DietProfile` (goal, BMI, activity, dietary preferences, allergies) and calls the AI provider for a 7-day plan.
- Only one `active` plan per user; regenerating replaces it.

### 5. MealLog — Compliance Stats
- Log a consumed meal, fetch today's logs, the last logged meal, and aggregate compliance stats against the active plan.

### 6. Supplements
- CRUD for supplements. Each supplement specifies either its own times or is linked to a meal slot — at least one is required.

### 7. Notifications (FCM)
- Register/unregister FCM device tokens for push notifications (`/api/v1/notifications/tokens`).

---

## API Reference

Base URL: `http://localhost:3000` (configurable via `PORT`). **`/api/v1/diet-plans` is the primary data entry point for the app.**

### Response Envelope

```json
{ "success": true, "data": { } }
```

Auth endpoints (`otp/verify`, `refresh`) return tokens at the top level without the `success` wrapper. Errors:

```json
{ "success": false, "message": "Human-readable error message" }
```

Some errors include a machine-readable `code` (e.g. `NON_PERSIAN_TEXT`) that mobile clients should branch on.

### Endpoints Summary

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/health` | No | Service health check |
| `GET` | `/api/v1/app-config` | No | App version gate (min/latest version, force update, store URL) |
| `POST` | `/api/v1/auth/otp/request` | No | Request OTP |
| `POST` | `/api/v1/auth/otp/verify` | No | Verify OTP, get tokens |
| `POST` | `/api/v1/auth/refresh` | No | Refresh access token |
| `POST` | `/api/v1/auth/logout` | Yes | Invalidate session |
| `GET` | `/api/v1/auth/me` | Yes | Get current user + diet profile options |
| `PATCH` | `/api/v1/auth/me` | Yes | Update user name |
| `DELETE` | `/api/v1/auth/me` | Yes | Permanently delete account |
| `GET` | `/api/v1/diet-profile/options` | Yes | Goals, activity levels, genders, dietary preferences |
| `GET` | `/api/v1/diet-profile` | Yes | Get current diet profile (with BMI / calorie target) |
| `PUT` | `/api/v1/diet-profile` | Yes | Create/update diet profile |
| `PUT` | `/api/v1/diet-profile/meal-slots` | Yes | Update meal slot enabled/time |
| `POST` | `/api/v1/diet-plans/generate` | Yes | Generate a new weekly AI diet plan |
| `GET` | `/api/v1/diet-plans` | Yes | Get the active diet plan |
| `GET` | `/api/v1/diet-plans/history` | Yes | List past diet plans |
| `DELETE` | `/api/v1/diet-plans/:id` | Yes | Delete a diet plan |
| `POST` | `/api/v1/meal-logs` | Yes | Log a consumed meal |
| `GET` | `/api/v1/meal-logs/last` | Yes | Get the most recently logged meal |
| `GET` | `/api/v1/meal-logs/today` | Yes | Get today's logged meals |
| `GET` | `/api/v1/meal-logs/stats` | Yes | Get compliance stats |
| `GET` | `/api/v1/supplements` | Yes | List supplements |
| `POST` | `/api/v1/supplements` | Yes | Add a supplement |
| `PATCH` | `/api/v1/supplements/:id` | Yes | Update a supplement |
| `DELETE` | `/api/v1/supplements/:id` | Yes | Remove a supplement |
| `POST` | `/api/v1/notifications/tokens` | Yes | Register an FCM device token |
| `DELETE` | `/api/v1/notifications/tokens/:token` | Yes | Unregister an FCM device token |
| `GET` | `/api/v1/workout-profile/options` | Yes | Disciplines, styles, goals, levels, locations, equipment, injuries |
| `GET` | `/api/v1/workout-profile` | Yes | Get current user workout profile |
| `PUT` | `/api/v1/workout-profile` | Yes | Create or update workout profile |
| `POST` | `/api/v1/workout-plans/generate` | Yes | Generate a weekly AI workout plan |
| `GET` | `/api/v1/workout-plans` | Yes | Get active workout plan with remaining limits |
| `GET` | `/api/v1/workout-plans/history` | Yes | List past workout plans (paginated) |
| `DELETE` | `/api/v1/workout-plans/:id` | Yes | Delete a workout plan |
| `POST` | `/api/v1/workout-plans/:id/swap-exercise` | Yes | Swap an exercise in a session (catalog-based) |

---

## Authentication Flow

```
Client                          Server                         Redis / DB
  │                               │                               │
  │── POST /otp/request ─────────►│                               │
  │   { mobileNumber, deviceId }  │── save OTP + deviceId ───────►│ Redis
  │◄── { success: true } ─────────│                               │
  │                               │                               │
  │── POST /otp/verify ──────────►│                               │
  │   { mobileNumber, otpCode,    │── validate OTP ──────────────►│ Redis
  │     deviceId }                │── find/create user ──────────►│ PostgreSQL
  │                               │── delete old sessions ───────►│ PostgreSQL
  │                               │── create new session ────────►│ PostgreSQL
  │◄── { accessToken,            │                               │
  │      refreshToken, user } ────│                               │
  │                               │                               │
  │── GET /api/v1/diet-plans ───────►│                               │
  │   Authorization: Bearer ...   │── verify JWT + session ──────►│ PostgreSQL
  │◄── { success, data } ─────────│                               │
```

**Auth middleware** (`auth.middleware.js`): extracts the Bearer token, verifies JWT signature/expiry, confirms an active session for `userId` + `deviceId`, and attaches `req.user`.

---

## AI Diet Plan Generation

### Provider Configuration

The AI layer supports **any OpenAI-compatible** chat-completions endpoint via environment variables:

| Variable | Default | Purpose |
|----------|---------|---------|
| `AI_PROVIDER` | `deepseek` | Provider identifier (informational) |
| `AI_BASE_URL` | `https://api.deepseek.com` | API base URL |
| `AI_API_KEY` | — | API key (falls back to `DEEPSEEK_API_KEY`) |
| `AI_MODEL` | `deepseek-chat` | Model name |
| `AI_TEMPERATURE` | `0.3` | Sampling temperature |

### Generation Pipeline

```
DietProfile
    │
    ▼
assertFullGenerationAllowed()   → Verifies user has remaining generations (read-only)
    │
    ▼
DietPlanPromptBuilder.build()   → Persian prompts with slot calorie shares, goal-based
    │                              protein range, as-eaten weights, variety constraints
    ▼
DietPlanAiClient.generate()     → POST /chat/completions (temperature from AI_TEMPERATURE)
    │
    ▼
JSON parse + Schema Validation  → 7 days, enabled meal slots, positive numbers
    │
    ▼
Server-side Validation          → validateDietPlanNumbers() [hard] & validateDietPlanVariety() [soft]
    │                             (±5% daily calories, safety floor, protein range, staple limits)
    ├── If invalid ─────────────► Single retry with issues feedback appended to prompt
    │
    ▼
Macro-derived Calories & Scaling→ Recompute calories = round(4P + 4C + 9F) for each meal;
    │                             proportional scaling fallback (0.75x - 1.3x) if off-target
    ▼
DietPlanRepository.create()     → Persisted as new active plan, archives previous active
    │
    ▼
Track Quota Usage               → Quota deducted only after successful persistence!
    │
    ▼
Response to client
```

### Validation, Scaling & Quota Rules

1. **Safety Floors & Targets**: Daily calorie target must never fall below biological safety floors (1500 kcal for males, 1200 kcal for females). Daily calorie total must match profile target within ±5%.
2. **Goal-Based Protein Range**: Calculated based on goal and activity level (e.g. 1.6–2.0 g/kg for weight loss, adjusted body weight for BMI ≥ 30, capped at 35% of calories). Deviations are a **soft** issue (they trigger the single retry but never fail the request).
3. **Macro-Derived Calories**: AI-reported meal calories are discarded for every generated plan and recomputed as `round(4 * proteinG + 4 * carbsG + 9 * fatG)` before validation, so the calorie checks run on the real values.
4. **Variety & Units (Soft Validation)**: Ingredient weights are as-eaten (prompt rule; names/titles never contain "cooked"/"raw" words and the validator does not check it); limits main staples in lunch/dinner per category (rice 7 = unlimited by day count, chicken 5, legumes 4, red meat 3, fish 3, potato 3, eggs 3, pasta 2), limits bread to at most 2 meals per day, and flags days where fat exceeds 40% of calories (soft; prompt target 20-35%); forbids brown rice in traditional Iranian chelo dishes.
5. **Single AI Retry**: Only hard number issues or duplicate dish titles justify a second AI call (other soft warnings are just logged). The use case sends a single retry request with the issue list. The AI client separately retries transient network/5xx/429 errors up to 3 attempts with a 1 s / 2 s delay, and invalid JSON once. The first plan is kept whenever it is hard-valid and the retry fails, errors out or is still hard-invalid, so a retry can never turn an acceptable plan into an error. Only hard issues (calories outside ±5%, below the safety floor, invalid numbers) can fail a request, after the scaling fallback.
6. **Quota Timing**: The 3-generation/7-day limit (and 5-swap/Tehran-day limit) is checked prior to AI invocation, but **consumed only after** the plan is validated and stored in the database. Failed generations or retries never consume user quota.

### Weekly Staple Skeleton (variety by construction)

Prompt-only variety rules were ignored by the model (rice 6-7 days, red meat 5-6 days), so `src/application/dietPlan/dietWeeklySkeleton.js` picks the main carbohydrate and protein of every lunch/dinner (and a breakfast style) **in code** for each generation and injects the table into the user prompt as a binding plan; the AI only invents dishes, amounts and macros.

- Greedy balanced selection with per-item targets and hard weekly caps (rice up to 7 days but at most once per day — it is the most frequent carbohydrate, 6-7 of the 14 main meals; pasta 2, potato 3, barley 2, bread 3; chicken 5, red meat 3, fish 3, legumes 4, eggs 3), kept within the validator limits.
- Adjacency: never the same protein in two consecutive main meals (yesterday's dinner vs today's lunch included) and never the same non-rice carbohydrate; rice may repeat only with a different protein.
- Familiar dishes: for every main meal the table lists up to 3 common Iranian dishes for the (carb, protein) pair from `dietDishCatalog.js` (قرمه‌سبزی، قیمه، فسنجان، خورش کرفس/بادمجان، عدس‌پلو، باقالی‌پلو، آش جو…), filtered by the user's restrictions (seafood-aware) and not repeated within the week while alternatives exist; snack slots get a distinct Iranian snack per slot/day (restriction-filtered). The model should prefer these over generic "خوراک X با Y" titles; olive oil may be up to 3 tablespoons per day and traditional khoresh are not stripped of the oil they need.
- Compatibility pairs (e.g. pasta only with chicken/red meat, no pasta with fish), different carb and protein in lunch vs dinner of the same day, no identical pair in the same slot on consecutive days, no egg breakfast on days with an egg main meal.
- Dietary preferences: vegan (legumes only), vegetarian (legumes + eggs), gluten free (no pasta/barley/bread), low-carb/keto (vegetable-based meals, rice/potato/bread limited). Allergy notes and preferences are parsed in code (see Allergies & Dietary Restrictions below) and shape the pools.
- A new random table per generation (injectable `rng` for tests); the plan-level retry reuses the same table.

### Allergies & Dietary Restrictions (safety)

Real output with the allergy note "ماهی" contained shrimp and trout dishes, so allergies are no longer left to the model:

- `src/application/dietPlan/dietRestrictions.js` parses the free-text `allergiesNotes` (fish, shellfish/shrimp — separate rules, "غذای دریایی" means both —, eggs, dairy, peanut, tree nuts, sesame, gluten, legumes, chicken, red meat) and the dietary preference ids (`vegan`, `vegetarian`, `dairy_free`, `gluten_free`) into restriction rules. Matching is conservative and Persian-aware (Arabic letters/ZWNJ normalized; `ماهیچه`, `سالاد شیرازی`, `شیرین`, `کره بادام‌زمینی`, `تخم‌مرغ` vs `مرغ` and `جوجه` vs `جو` are handled).
- The weekly skeleton removes forbidden proteins, carbs and breakfast styles. Fish and shellfish share one skeleton slot: a fish allergy keeps a shrimp-only slot (max 2 days), a shrimp allergy keeps a fish-only slot, a seafood allergy removes it.
- The prompt adds a hard "⛔ forbidden ingredients" block with top priority.
- **Every generated meal is checked** (title and ingredient names). A violation is a *hard* issue: it triggers the plan-level retry with the violation list, and a plan that still contains an allergen is **never stored** (502, quota not consumed). The meal swap applies the same check (retry once, then fail).
- Limitations: free text is matched by keywords, so rare spellings or allergens outside the list are not caught; the AI still receives the original note.

### Offline Plan Evaluators

Offline evaluation scripts are available to score generated plans against profiles without network or database dependencies:

**Diet Plan Evaluator:**
```bash
node scripts/evaluateDietPlan.js tests/fixtures/dietPlanSamples/user1_profile.json tests/fixtures/dietPlanSamples/user1_plan.json
```
Outputs a diagnostic report with day-by-day macro deviations, slot shares, variety warnings, and an overall 0–100 quality score.

**Workout Plan Evaluator:**
```bash
node scripts/evaluateWorkoutPlan.js tests/fixtures/workoutPlanSamples/test1_bodybuilding_90min.json
```
Outputs a diagnostic report with session-by-session realistic duration estimates, time budget fill % (70–110%), skeleton muscle/slot coverage, impact safety under injury caution mode, banned mains, session clones, duplicate titles, and an overall 0–100 quality score.

---

## Push Notifications

`src/infrastructure/notifications/` provides Firebase Admin (FCM) integration for managing device tokens (`/api/v1/notifications/tokens`). Reminders are managed locally by the client application. Firebase Admin credentials can be configured via environment variables — see [Environment Variables](#environment-variables).

---

## API Versioning & App Update Gate

All API routes are prefixed with `/api/v1`. There is only one Flutter client today, but the prefix is in place from the start so a future breaking change (e.g. a new diet-plan response shape) can ship as `/api/v2` alongside `/v1` without forcing every installed app to update immediately.

Since the app is distributed through app stores (Bazaar, Google Play, ...) the backend has no control over whether a user updates. `GET /api/v1/app-config` (no auth) lets the Flutter app self-check on startup:

```json
{
  "success": true,
  "data": {
    "latestVersion": "1.0.0",
    "minSupportedVersion": "1.0.0",
    "forceUpdate": false,
    "updateUrl": "https://cafebazaar.ir/app/com.fitsho.app",
    "releaseNotes": ["Item 1", "Item 2"]
  }
}
```

Client behavior:
- installed version `< minSupportedVersion` → block the app with a non-dismissible "please update" dialog linking to `updateUrl`.
- `minSupportedVersion` ≤ installed version `< latestVersion` → show a dismissible "update available" banner.
- `releaseNotes` (optional, from `APP_RELEASE_NOTES`, items separated by `|` or newline) → list of changes shown in the update dialog; empty array when unset.
- `forceUpdate: true` → treat like being below `minSupportedVersion` regardless of the actual version (a kill-switch for a bad release).

Values are read from env (`APP_LATEST_VERSION`, `APP_MIN_SUPPORTED_VERSION`, `APP_FORCE_UPDATE`, `APP_UPDATE_URL`, `APP_RELEASE_NOTES`) — update and restart/redeploy the server to change them; there's no admin panel yet.

---

## Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | HTTP port (default: `3000`) |
| `NODE_ENV` | No | `test`/`development` = sandbox or fixed OTP; `production` = SMS.ir production |
| `DATABASE_URL` | Yes | PostgreSQL connection string (`fitsho_db`) |
| `REDIS_URL` | Yes | Redis connection string |
| `JWT_SECRET` | Yes | Secret for signing JWTs |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | No | Token TTLs (code defaults: `15m` / `7d`) |
| `SMS_IR_SANDBOX_API_KEY` / `SMS_IR_SANDBOX_TEMPLATE_ID` | Dev | Sandbox OTP delivery |
| `SMS_IR_API_KEY` / `SMS_IR_TEMPLATE_ID` | Prod | Production OTP delivery |
| `SMS_IR_VERIFY_PARAMETER_NAME` | No | Template parameter name (default `Code`) |
| `AI_PROVIDER` / `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` / `AI_TEMPERATURE` | Yes* | Diet/workout plan AI provider config |
| `AI_WORKOUT_MAX_TOKENS` | No | Max completion tokens for workout plan AI generation (default `12000`) |
| `AI_WORKOUT_TEMPERATURE` | No | Sampling temperature for workout plan AI generation (default `0.3`) |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` | Yes* | Fallback for `AI_API_KEY` / `AI_BASE_URL` |
| `FIREBASE_PROJECT_ID` | Yes | Firebase Admin service account project |
| `FIREBASE_CLIENT_EMAIL` | Yes | Firebase Admin service account email |
| `FIREBASE_PRIVATE_KEY` | Yes | Firebase Admin service account private key (`\n` newlines) |
| `OTP_EXPIRY_SECONDS` | No | Documented for reference (Redis TTL is 300s in code) |
| `APP_LATEST_VERSION` / `APP_MIN_SUPPORTED_VERSION` | No | Served by `GET /api/v1/app-config` for the Flutter update gate (default `1.0.0`) |
| `APP_FORCE_UPDATE` | No | `true` forces every client to update regardless of version (default `false`) |
| `APP_UPDATE_URL` | No | Store link shown by the client's update dialog |

\* At least one of `AI_API_KEY` or `DEEPSEEK_API_KEY` must be set for diet plan generation.

---

## Setup

### Prerequisites

- Node.js (LTS)
- Docker & Docker Compose
- npm

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your values (JWT_SECRET, AI_API_KEY, Firebase credentials)

# 3. Start PostgreSQL and Redis
docker-compose up -d

# 4. Run database migrations
npx prisma migrate dev

# 5. Start development server (with hot reload)
npm run dev
```

### Production

```bash
npm start
```

Server entry point: `src/interfaces/http/server.js`

### NPM Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `start` | `node src/interfaces/http/server.js` | Production server |
| `dev` | `nodemon src/interfaces/http/server.js` | Development with reload |
| `test` | Jest | Run all tests |
| `test:watch` | Jest `--watch` | Watch mode |
| `test:coverage` | Jest `--coverage` | Coverage report |

---

## Testing

The project uses **TDD**: write failing tests first, implement minimal code, refactor.

```bash
npm test
```

| Directory | Scope |
|-----------|-------|
| `tests/integration/` | Full HTTP request/response cycle via Supertest |
| `tests/unit/` | Isolated use cases, services, AI config, prompt builder |
| `tests/health.test.js` | Health endpoint smoke test |

Integration tests require running PostgreSQL and Redis (same as `docker-compose up -d`). Tests run sequentially (`maxWorkers: 1`) to avoid database conflicts. Coverage output is written to `coverage/`.

---

## Error Handling

All application errors extend `AppError`:

| Error Class | HTTP Status | `code` | When |
|-------------|-------------|--------|------|
| `ValidationError` | 400 | — | Invalid input (missing fields, wrong types) |
| `InvalidOtpError` | 400 | `INVALID_OTP` | Wrong OTP code on verify |
| `OtpExpiredError` | 400 | `OTP_EXPIRED` | OTP missing or expired on verify |
| `UnauthorizedError` | 401 | — | Invalid/expired token or session |
| `NotFoundError` | 404 | — | Resource not found (diet plan, supplement) |
| `ConflictError` | 409 | — | Duplicate resource |
| `NonPersianTextError` | 422 | `NON_PERSIAN_TEXT` | Latin letters in user-provided text fields |
| `ExternalServiceError` | 502 | — | AI provider failure or invalid response |
| Unhandled | 500 | — | Unexpected server error |

---

## Development Conventions

1. **Clean Architecture**: New features add a use case in `application/`, a repository in `infrastructure/`, and a route + controller in `interfaces/`.
2. **TDD**: Write tests in `tests/` before implementing logic.
3. **ES Modules**: All source files use `import`/`export` (`.js` extension required).
4. **Persian content**: AI-generated diet plans and prompts are in Persian; API field names and error messages are in English.
5. **Single session**: Only one active session per user; new login invalidates previous tokens.
6. **No Persian comments in code**: Comments and identifiers are in English.
7. **Dependency injection**: Controllers instantiate repositories and wire use cases at module level.
