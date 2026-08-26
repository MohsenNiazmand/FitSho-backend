# Flutter Client Integration

Guide for integrating the What2Eat backend with the Flutter app.

## Bootstrap after login

Call `GET /api/auth/me` after OTP verify. Response includes `recipeOptions`:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "mobileNumber": "09123456789",
    "name": null,
    "recipeOptions": {
      "countries": [
        { "id": "iran", "label": "ایران", "isAvailable": true },
        { "id": "japan", "label": "ژاپن", "isAvailable": false }
      ],
      "dietaryPreferences": [
        { "id": "vegan", "label": "وگان", "isAvailable": true }
      ]
    }
  }
}
```

- Use `id` as API value, `label` for UI text.
- If `isAvailable` is `false`, show locked/disabled (Pro later).
- No separate preferences API — selections go directly to generate.

## Delete account

`DELETE /api/auth/me` (requires `Authorization` header).

Permanently deletes the user and all related data (sessions, favorites, diet profile, diet plans, meal logs, FCM tokens, supplements) via cascading delete. There is no undo.

```json
{ "success": true, "message": "Account deleted successfully" }
```

After a successful response, discard the local access/refresh tokens and any cached user/session state, and navigate to the login/onboarding screen — the tokens are invalidated server-side (401 on next use) since the session row is deleted along with the user.

## Generate recipe

`POST /api/recipes/generate`

When image search is configured (`UNSPLASH_ACCESS_KEY`), the response may include an `image` field with a direct HTTPS URL suitable for `CachedNetworkImage`. If no image is found, the field is omitted — use your local placeholder in Flutter.

Newly generated recipes always include `isFavorite: false`.

## List and detail recipes

`GET /api/recipes` and `GET /api/recipes/:id` accept an optional `Authorization` header.

- Authenticated: each recipe includes `isFavorite: boolean` for the current user.
- Unauthenticated: recipes are returned with `isFavorite: false`.
- Use `isFavorite` on the detail screen heart icon — no need to call `GET /api/favorites` only to check one recipe.
- Keep `GET /api/favorites` for the Favorites tab list.

**At least one** of these must be set:

| Field | Type | Example |
|-------|------|---------|
| `countries` | `string[]` | `["iran"]` |
| `dietaryPreferences` | `string[]` | `["vegan"]` |
| `ingredients` | `string[]` | `["مرغ", "پیاز"]` |
| `calorieLimit` | `number` | `600` |
| `servings` | `integer` | `2` |
| `notes` | `string` | `غذای سبک، تند نباشد` |

**Always optional:**

| Field | Type | Example |
|-------|------|---------|
| `tools` | `string[]` | `["تابه"]` |
| `exclusions` | `string[]` | `["چلو مرغ", "سالاد الویه"]` |

### Example requests

Calorie-only (gym):

```json
{ "calorieLimit": 600, "servings": 1 }
```

Country-only:

```json
{ "countries": ["italy"] }
```

Dietary-only:

```json
{ "dietaryPreferences": ["vegan"] }
```

Full example:

```json
{
  "countries": ["iran"],
  "dietaryPreferences": ["high_protein"],
  "ingredients": ["مرغ"],
  "tools": ["قابلمه"],
  "calorieLimit": 800,
  "servings": 2,
  "exclusions": ["چلو مرغ", "سالاد الویه"],
  "notes": "غذای اصلی، تند نباشد"
}
```

## Error codes (branch on `code`)

| HTTP | code | When |
|------|------|------|
| 400 | — | Validation (empty body, unknown country id, locked option) |
| 400 | `INVALID_OTP` | Wrong OTP on `/api/auth/otp/verify` |
| 400 | `OTP_EXPIRED` | OTP missing/expired on `/api/auth/otp/verify` |
| 401 | — | Missing/invalid token |
| 422 | `NON_PERSIAN_TEXT` | Latin letters in Persian text fields |
| 422 | `FORBIDDEN_INGREDIENTS` | Blocked terms in ingredients/tools/notes |
| 502 | — | AI provider failure |

Example:

```json
{
  "success": false,
  "message": "فقط حروف فارسی مجاز است. عدد فارسی یا انگلیسی مشکلی ندارد.",
  "code": "NON_PERSIAN_TEXT"
}
```

## Persian input on client

Backend rejects Latin letters in user text fields. Recommended Flutter formatter:

- Allow Persian/Arabic letters, Persian/ASCII digits, spaces, common punctuation.
- Country/dietary ids are English slugs from `recipeOptions` — send as-is, do not transliterate.

## Emulator networking

- Physical device on same LAN: use host machine IP + `PORT`.
- Android emulator: `adb reverse tcp:3000 tcp:3000` then `http://127.0.0.1:3000`.
- Genymotion: often `http://10.0.3.2:3000`.

## Suggested Flutter UX

- Load `recipeOptions` from `/me` once per session.
- Multi-select countries and dietary preferences (respect `isAvailable`).
- Optional sections: ingredients, tools, calorie, servings, exclusions (chips), notes (textarea).
- Client validation: at least one constraint before submit — not all fields required.

## My Diet ("رژیم من") module

New bottom-nav tab for personalized weekly diet plans, meal reminders, and supplements.

### Flow

1. On first open: show onboarding form → `PUT /api/diet-profile`
2. Load options from `GET /api/diet-profile/options` (genders, goals, activityLevels, dietaryPreferences)
3. Generate plan → `POST /api/diet-plans/generate` (requires profile)
4. Show weekly plan from `GET /api/diet-plans` (active plan)
5. Let user set meal times → `PUT /api/diet-profile/meal-slots`
6. Register FCM token after notification permission → `POST /api/notifications/tokens`
7. Manage supplements → `GET/POST/PATCH/DELETE /api/supplements`
8. Show last eaten meal on home → `GET /api/meal-logs/last`
9. Mark meal as eaten → `POST /api/meal-logs` with `{ slot, day }`

### Diet profile — `PUT /api/diet-profile`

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
| `dietaryPreferences` | string[] | no |
| `allergiesNotes` | string (Persian) | no |

### Meal slots — `PUT /api/diet-profile/meal-slots`

Fixed 5 keys: `breakfast`, `morning_snack`, `lunch`, `afternoon_snack`, `dinner`.

Each: `{ "enabled": true, "time": "08:00" }` (HH:mm, Asia/Tehran on server).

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

Day keys: `saturday` … `friday` (English). UI labels in Persian.

### FCM token — `POST /api/notifications/tokens`

```json
{ "token": "fcm-device-token", "deviceId": "uuid", "platform": "android" }
```

Notification payload `data.type`:

- `meal_reminder` — fields: `slot`, `day`
- `supplement_reminder` — fields: `supplementId`

Tap notification → open My Diet tab and show that meal/supplement.

### Supplements — `POST /api/supplements`

```json
{
  "name": "ویتامین D",
  "dosageNote": "یک عدد بعد از صبحانه",
  "times": ["08:00", "20:00"],
  "linkedMealSlot": "breakfast"
}
```

### Firebase setup (Flutter side)

1. Create Firebase project, add Android/iOS apps
2. Enable Cloud Messaging
3. Request notification permission on My Diet first visit
4. Send token to backend after login
5. Handle foreground/background notification taps

Backend env: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
