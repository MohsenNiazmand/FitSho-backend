# APP METADATA / SHARED CATALOG FEATURE - Backend

## هدف کلی
پیاده‌سازی یک سیستم متادیتای مرکزی برای نگهداری تمام مقادیر ثابت و پیکربندی‌پذیر پلتفرم. این مقادیر توسط هر دو اپ (کاربر و پنل ادمین) مصرف می‌شوند.

## انواع متادیتا

| نوع (type) | توضیح | مثال |
|---|---|---|
| `muscle_group` | گروه‌های عضلانی | chest, back, legs |
| `exercise_category` | دسته‌بندی حرکات | strength, cardio, flexibility |
| `movement_pattern` | الگوی حرکتی | push, pull, squat, hinge, lunge, core, carry |
| `workout_type` | نوع تمرین | HIIT, circuit, strength, endurance |
| `equipment` | تجهیزات ورزشی | dumbbell, barbell, cable, bodyweight |
| `injury_type` | انواع آسیب | knee, shoulder, back, ankle |
| `goal` | اهداف تمرین | weight_loss, muscle_gain, endurance |
| `difficulty_level` | سطح دشواری | beginner, intermediate, advanced |

## ساختار داده

### مدل `AppMetadataItem`
هر آیتم دارای فیلدهای زیر است:
- `id`: شناسه یکتا (UUID)
- `type`: نوع متادیتا (از جدول بالا)
- `key`: کلید انگلیسی یکتا در هر type (مثل `chest`)
- `labelFa`: برچسب فارسی (مثل `سینه`)
- `labelEn`: برچسب انگلیسی (مثل `Chest`)
- `icon`: آیکون اختیاری (نام آیکون)
- `order`: ترتیب نمایش
- `isActive`: فعال/غیرفعال
- `metadata`: JSON اضافه برای هر نوع (مثلاً رنگ، گروه بدنی)
- `createdAt`, `updatedAt`

### مدل `AppMetadataVersion`
برای versioning کش:
- `id`: شناسه
- `version`: عدد صحیح افزایشی
- `updatedAt`: آخرین زمان تغییر

---

## فازهای توسعه

### Phase 1: Database Schema & Migration (✅ Done)
**هدف:** اضافه کردن جداول `AppMetadataItem` و `AppMetadataVersion` به Prisma schema.

**تسک‌ها:**
1. اضافه کردن مدل `AppMetadataItem` به `prisma/schema.prisma`
2. اضافه کردن مدل `AppMetadataVersion` به `prisma/schema.prisma`
3. اجرای `npx prisma migrate dev --name add_app_metadata`
4. ایجاد فایل seed اولیه در `prisma/seedMetadata.js` شامل تمام مقادیر پیش‌فرض برای همه ۸ نوع متادیتا
5. اجرای seed و تأیید داده‌ها

**مقادیر seed اولیه:**

```
muscle_group: chest, back, legs, arms, shoulders, core, glutes, calves, full_body
exercise_category: strength, cardio, flexibility, mobility, balance, plyometric
movement_pattern: push, pull, squat, hinge, lunge, core, carry, rotation
workout_type: strength_training, HIIT, circuit, endurance, yoga, pilates, crossfit
equipment: bodyweight, dumbbell, barbell, cable, resistance_band, machine, kettlebell, pull_up_bar
injury_type: knee, shoulder, lower_back, upper_back, ankle, wrist, neck, hip, elbow
goal: weight_loss, muscle_gain, endurance, flexibility, general_fitness, rehabilitation
difficulty_level: beginner, intermediate, advanced (elite removed and merged into advanced in B13)
```

**Commit Message:** `feat(metadata): add AppMetadata schema and seed initial catalog values`

---

### Phase 2: Repository & Service Layer (✅ Done)
**هدف:** پیاده‌سازی لایه دیتا و بیزنس لاجیک.

**تسک‌ها:**
1. ایجاد `src/infrastructure/database/AppMetadataRepository.js` با متدهای:
   - `getAllActive()` → برگرداندن همه آیتم‌های فعال گروه‌بندی‌شده بر اساس `type`
   - `getCurrentVersion()` → برگرداندن آخرین شماره نسخه
   - `getByType(type)` → برگرداندن آیتم‌های یک نوع خاص
   - `create(data)` → ایجاد آیتم جدید + افزایش نسخه
   - `update(id, data)` → ویرایش آیتم + افزایش نسخه
   - `delete(id)` → حذف آیتم + افزایش نسخه
   - `reorder(type, orderedIds)` → تغییر ترتیب آیتم‌ها
2. ایجاد `src/application/AppMetadataService.js` با همان متدها بعلاوه validation

**Commit Message:** `feat(metadata): implement AppMetadata repository and service layer`

---

### Phase 3: Public API Endpoint (برای اپ کاربر) (✅ Done)
**هدف:** endpoint عمومی که اپ موبایل بدون احراز هویت می‌تواند فراخوانی کند.

**تسک‌ها:**
1. ایجاد `src/interfaces/http/routes/metadataRoutes.js`
2. پیاده‌سازی `GET /api/v1/metadata` با query param اختیاری `?version=X`:
   - اگر `version` ارسال شد و با نسخه فعلی برابر بود → `304 Not Modified` یا `{ upToDate: true }`
   - در غیر این صورت → کل کاتالوگ به صورت گروه‌بندی شده + شماره نسخه
3. پیاده‌سازی `GET /api/v1/metadata/version` → فقط شماره نسخه فعلی (lightweight check)
4. اضافه کردن `Cache-Control` header مناسب
5. ثبت route در `server.js`

**ساختار Response:**
```json
{
  "version": 7,
  "updatedAt": "2026-09-28T10:00:00Z",
  "catalog": {
    "muscle_group": [
      { "key": "chest", "labelFa": "سینه", "labelEn": "Chest", "icon": "chest_icon", "order": 1 }
    ],
    "exercise_category": [...],
    ...
  }
}
```

**Commit Message:** `feat(metadata): add public GET /api/v1/metadata endpoint with versioning`

---

### Phase 4: Admin API Endpoints (برای پنل ادمین) (✅ Done)
**هدف:** CRUD کامل برای مدیریت متادیتاها از پنل ادمین.

**تسک‌ها:**
1. اضافه کردن routes زیر به `src/interfaces/http/routes/adminRoutes.js` (همه با middleware `adminAuth`):
   - `GET /api/v1/admin/metadata` → لیست همه آیتم‌ها با pagination و filter by type
   - `POST /api/v1/admin/metadata` → ایجاد آیتم جدید
   - `PUT /api/v1/admin/metadata/:id` → ویرایش آیتم
   - `DELETE /api/v1/admin/metadata/:id` → حذف آیتم
   - `PATCH /api/v1/admin/metadata/reorder` → تغییر ترتیب
2. اضافه کردن validation با Joi برای هر endpoint
3. نوشتن تست‌های integration در `tests/integration/admin/adminMetadata.test.js`

**Commit Message:** `feat(metadata): add admin CRUD endpoints for metadata management`

---

### Phase 5: Integration & Tests (✅ Done)
**هدف:** تست کامل و اطمینان از صحت عملکرد.

**تسک‌ها:**
1. نوشتن تست یونیت برای `AppMetadataService`
2. تست versioning: وقتی آیتمی ایجاد/ویرایش/حذف می‌شود شماره نسخه افزایش می‌یابد
3. تست public endpoint بدون token
4. تست admin endpoints با token معتبر و نامعتبر
5. بررسی response format

**Commit Message:** `test(metadata): add integration and unit tests for app metadata`

---

## نکات معماری
- **Versioning**: هر تغییر در هر آیتم متادیتا باید `AppMetadataVersion.version` را یک واحد افزایش دهد (atomic)
- **Public endpoint**: نیاز به token ندارد اما rate limiting باید اعمال شود
- **Cache-Control**: روی public endpoint `max-age=3600` تنظیم شود
- **Backward compatibility**: فیلدهای جدید اضافه شود، فیلدی حذف نشود

---
*پس از اتمام هر فاز، کامیت انجام و (✅ Done) جلوی نام فاز قرار گیرد.*
