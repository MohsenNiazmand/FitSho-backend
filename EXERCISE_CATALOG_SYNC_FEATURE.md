# EXERCISE CATALOG & WORKOUT VOCABULARY HARMONIZATION - Backend Architecture Specification

## هدف کلی
اصلاح بنیادین و هماهنگ‌سازی معماری کاتالوگ ۶۹۸ حرکتی، پیکربندی گزینه‌های تمرینی (`workoutOptionsConfig.js`)، متادیتای سیستم (`seedMetadata.js`) و موتور فیلتر تمرینات (`exerciseFilter.js`) به همراه مهاجرت داده‌های موجود و تضمین ایمنی پزشکی و جلوگیری از خالی ماندن سطل‌های تمرینی.

---

## تحلیل و اصلاح ۸ حفره و باگ بحرانی

### ۱. حل معضل خالی شدن بخش اصلی (`mains`) برای رشته‌های Flexibility و Corrective
- **ریشه باگ:** اگر دسته‌های `mobility`, `flexibility`, `balance` را «عمومی» تلقی کنیم و `mains` را با شرط نفی `!UNIVERSAL` فیلتر کنیم، برای کاربری که رشته‌اش `flexibility` (یوگا/پیلاتس/کشش) است، تمام حرکاتش وارد warmup و cooldown شده و حرکات قدرتی هم به دلیل عدم تطابق رشته حذف می‌شوند. در نتیجه بخش اصلی (`mains`) کاملاً خالی می‌ماند.
- **راهکار بر پایه «نقش حرکت» (Role-Based Partitioning):**
  - فقط و فقط دستهٔ `mobility` به عنوان گرم کردن عمومی (`warmup`) در نظر گرفته می‌شود (گرم کردن مفصلی برای همه ورزشکاران مشترک است).
  - دستهٔ `flexibility` به سطل سرد کردن (`cooldown`) تخصیص می‌یابد.
  - دسته‌های `balance`، `plyometric` و حرکات قدرتی/هوازی بر حسب رشته در سطل اصلی (`mains`) قرار می‌گیرند.
  ```javascript
  const WARMUP_CATEGORIES = new Set(['mobility']);
  const COOLDOWN_CATEGORIES = new Set(['flexibility']);

  const warmups   = allowed.filter(e => WARMUP_CATEGORIES.has(e.category));
  const cooldowns = allowed.filter(e => COOLDOWN_CATEGORIES.has(e.category));
  const mains     = allowed.filter(e => !WARMUP_CATEGORIES.has(e.category) && !COOLDOWN_CATEGORIES.has(e.category));
  ```
  با این تفکیک، حرکات `balance` (مانند جنگجو، تعادل تک‌پا و ...) در `mains` باقی می‌مانند و برنامه یوگا/پیلاتس دارای بخش اصلی پربار خواهد بود.

---

### ۲. رفع سردرگمی دسته `balance`
- با مدل مبتنی بر نقش حرکت بالا، حرکات تعادلی (`balance`) دیگر در هیچ سطلی گم یا دور ریخته نمی‌شوند و به عنوان تمرینات بخش اصلی در کنار تمرینات تخصصی رشته قرار می‌گیرند.

---

### ۳. اصلاح منطق فیلتر تجهیزات: تفسیر جایگزین («یا» به جای «و»)
- **ریشه باگ:** در `seedExercises.js`، آرایه تجهیزات بیانگر *وسایل جایگزین قابل اجرا* است؛ مثلاً گابلت اسکات `["dumbbell", "kettlebell"]` یا ددلیفت رومانیایی `["barbell", "dumbbell"]` دارد. شرط قبلی `every()` باعث می‌شد کاربری که فقط دمبل دارد هر دو حرکت را از دست بدهد. همچنین در نرمال‌سازی لوکیشن، اگر شرط `some()` روی تجهیزات باشگاهی اعمال می‌شد، ددلیفت رومانیایی به اشتباه `gym` اختصاصی می‌شد.
- **راهکار در `exerciseFilter.js`:**
  ```javascript
  const ALWAYS_AVAILABLE = new Set(['none', 'bodyweight']);
  const requiredEquipment = (exercise.equipment || []).filter(eq => !ALWAYS_AVAILABLE.has(eq));
  // شرط «یا»: اگر نیاز به ابزار ندارد یا حداقل یکی از ابزارهای موردنیاز در تجهیزات کاربر موجود است
  const isEquipmentSatisfied = requiredEquipment.length === 0 || requiredEquipment.some(eq => userEquipment.includes(eq));
  ```
- **راهکار در نرمال‌سازی مکان (`normalizeExercise`):**
  حرکت زمانی `gym` محض است که **تمام** ابزارهای آن باشگاهی باشند:
  ```javascript
  const GYM_ONLY_EQUIPMENT = new Set(['barbell', 'cable', 'machine']);
  const isGymOnly = item.equipment && item.equipment.length > 0 && item.equipment.every(e => GYM_ONLY_EQUIPMENT.has(e));
  const locations = isGymOnly ? ['gym'] : ['gym', 'home'];
  ```

---

### ۴. تغییر `pullup_bar` به `pull_up_bar` و اسکریپت مهاجرت داده (Data Migration)
- **ریشه باگ:** در متادیتای سیستم و سید تمرینات مقدار `pull_up_bar` ثبت شده است، اما `workoutOptionsConfig.js` مقدار `pullup_bar` داشت. تغییر نام ساده در کانفیگ باعث بی‌اعتبار شدن پروفایل‌های ذخیره‌شده کاربران قبلی (`WorkoutProfile.equipment`) و حذف حرکات بارفیکس برای آنان می‌شد.
- **راهکار:**
  1. هماهنگ‌سازی کانفیگ به `pull_up_bar`.
  2. اجرای یک مایگریشن داده‌ای در دیتابیس (SQL / Prisma Script) برای به‌روزرسانی رکوردهای پیشین:
  ```javascript
  await prisma.$executeRawUnsafe(`
    UPDATE "WorkoutProfile"
    SET equipment = array_replace(equipment, 'pullup_bar', 'pull_up_bar')
    WHERE 'pullup_bar' = ANY(equipment);
  `);
  ```
  3. اعتبارسنجی در `WorkoutProfileUseCases.js` به صورت پویا از `workoutOptionsService.getOptions()` مقادیر مجاز را استخراج می‌کند، بنابراین با این تغییر و مایگریشن، هیچ خطای ولیدیشنی رخ نخواهد داد.

---

### ۵. همگام‌سازی متادیتای سیستم و افزایش نسخه متادیتا (`AppMetadataVersion`) - فاز B0
- **ریشه مشکل:** `prisma/seedMetadata.js` مقادیر قدیمی `workout_type` را داشت، متادیتایی برای `location` و `discipline` ارائه نمی‌داد، بین اهداف (`weight_loss` در متادیتا در برابر `fat_loss` در کانفیگ، `rehabilitation` در برابر `pain_relief/posture_correction`) ناهماهنگی بود، و از همه مهم‌تر هرگز مقدار `AppMetadataVersion.version` را افزایش نمی‌داد؛ در نتیجه کلاینت‌ها همیشه نسخه کش‌شده را استفاده می‌کردند.
- **راهکار:**
  - افزودن دسته‌های متادیتای `location` (`gym`, `home`) و `discipline` (همان ۵ رشته استاندارد).
  - هماهنگ‌سازی کامل `goal` و تنظیم سطوح ورزشی (سطح `elite` در فاز B13 به دلیل عدم پشتیبانی در کلاینت حذف و با `advanced` ادغام گردید).
  - اعمال خودکار افزایش نسخه در پایان سید متادیتا:
  ```javascript
  await prisma.appMetadataVersion.upsert({
    where: { id: existingVersion?.id ?? 'default' },
    update: { version: { increment: 1 } },
    create: { version: 1 }
  });
  ```

---

### ۶. محافظت از ویرایش‌های ادمین در فرآیند Upsert (حفظ فیلدهای دستی)
- **ریشه تناقض:** در فرآیند سیدینگ مجدد (مثلاً در هر دیپلوی)، استفاده از بلوک `update` خام باعث می‌شد توضیحات اصلاح‌شده فارسی، نکات اجرایی (`cue`)، لینک‌های مدیا (`gifUrl` و `videoUrl`) که ادمین با زحمت در پنل ثبت کرده با مقادیر خام فایل بازنویسی و پاک شوند.
- **راهکار:**
  - استفاده از فیلد `isCustomized Boolean @default(false)` در مدل `Exercise` یا شرط‌گذاری در آپدیت: در صورتی که حرکتی دارای `gifUrl` یا `videoUrl` بود یا پرچم شخصی‌سازی داشت، فیلدهای متنی و مدیا بازنویسی نشوند و تنها نگاشت‌های ساختاری سیستم (مانند رشته‌ها و لوکیشن‌ها) به‌روز شوند.

---

### ۷. ایمنی پزشکی، شرایط با ارجاع بالا و گارد کاتالوگ خالی
- **ریشه باگ:**
  - مواردی مانند `recent_surgery` (جراحی اخیر)، `pregnancy` (بارداری)، `heart_condition` (عارضه قلبی) و `hypertension` (فشار خون بالا) نباید صرفاً با یک نگاشت فرضی در فیلتر کاتالوگ پاک شوند تا کاتالوگ به صفر برسد و هوش مصنوعی با لیست خالی مواجه شود.
  - این موارد در کانفیگ با پرچم `requiresReferral: true` مشخص شده‌اند.
- **راهکار دولایه:**
  1. **لایه UseCase:** قبل از ورود به تولید برنامه، در صورتی که کاربر شرایط پزشکی با `requiresReferral: true` دارد، فرآیند متوقف شده و خطای صریح ۴۲۲ (`MEDICAL_REFERRAL_REQUIRED`) همراه با پیام لزوم تایید پزشک برگشت داده می‌شود.
  2. **گارد ایمنی در `exerciseFilter.js`:**
  ```javascript
  if (allowed.length === 0 || mains.length === 0) {
    throw new AppError(
      'تعداد حرکات مجاز بر اساس محدودیت‌های انتخابی برای تولید برنامه کافی نیست.',
      422,
      'EMPTY_EXERCISE_POOL'
    );
  }
  ```

---

### ۸. سنجه‌ها و تست‌های عددی دقیق برای پذیرش (Phase B4)
پوشش تست `exerciseFilter.js` باید از ۰٪ به بالای ۹۰٪ برسد و معیارهای عددی زیر را در تست‌های اتوماتیک پاس کند:
1. **پوشش ۱۰ گانه:** به ازای تمام ترکیب‌های ۵ رشته × ۲ مکان (۱۰ حالت مختلف)، هر سه سطل باید ناخالی باشند:
   - `warmups.length >= 3`
   - `mains.length >= 10`
   - `cooldowns.length >= 3`
2. **کاربر خانگی بدون تجهیزات:** برای `location: 'home'` و `equipment: []`، حداقل ۲۰ حرکت وزن بدن در دسترس باشد (`mains.length >= 20`).
3. **ایمنی ارتوپدی دیسک کمر:** کاربری با آسیب `low_back_disc` باید دقیقاً ۰ حرکت با منع `lower_back` دریافت کند.
4. **تایید منطق OR تجهیزات:** کاربری که در خانه فقط `['dumbbell']` دارد باید حرکات چند ابزاره مانند `goblet_squat` و `romanian_deadlift` را دریافت کند.

---

## جدول نگاشت رسمی رشته‌ها (DISCIPLINE_MAP)

```javascript
export const DISCIPLINE_MAP = {
  strength_training: ['bodybuilding', 'fitness'],
  powerlifting:      ['bodybuilding'],
  calisthenics:      ['fitness'],
  plyometric:        ['fitness'],
  HIIT:              ['fitness', 'cardio'],
  crossfit:          ['fitness', 'cardio'],
  endurance:         ['cardio'],
  yoga:              ['flexibility'],
  pilates:           ['flexibility'],
  rehabilitation:    ['corrective'],
};
```

---

## ترتیب دقیق فازهای اجرایی بک‌اند (Execution Sequence)

### Phase B0: App Metadata Synchronization & Version Bump
- [x] افزودن متادیتای نوع `location` (`gym`, `home`) به `prisma/seedMetadata.js`.
- [x] افزودن متادیتای نوع `discipline` با ۵ رشته استاندارد (`bodybuilding`, `fitness`, `corrective`, `cardio`, `flexibility`).
- [x] هماهنگ‌سازی مقادیر `workout_type`، `goal` و `difficulty_level` (افزودن `elite`).
- [x] پیاده‌سازی مکانیزم افزایش نسخه (`AppMetadataVersion.version`) در انتهای اجرای سید.
- [x] اجرای سید متادیتا و بررسی تغییر نسخه.

### Phase B1: Seeding Engine Refactor & Admin Edit Protection
- [x] پیاده‌سازی تابع `normalizeExercise(item)` با منطق اصلاح‌شده `every` برای لوکیشن‌های باشگاهی.
- [x] اصلاح حلقه `seedExercises()` با منطق Upsert هوشمند جهت عدم رونویسی فیلدهای دستکاری‌شده توسط ادمین (`cue`, `gifUrl`, `videoUrl`).
- [x] اتصال اجرای سید تمرینات در `prisma/seed.js`.
- [x] سید کردن حرکات در پایگاه‌داده و تایید انتقال کامل فیلدهای ساختاری.

### Phase B2: Configuration Harmonization & Data Migration
- [x] اصلاح کلید `pullup_bar` به `pull_up_bar` در `src/application/workout/workoutOptionsConfig.js`.
- [x] افزودن سطح `elite` به `LEVELS` در `workoutOptionsConfig.js`.
- [x] ایجاد و اجرای اسکریپت مایگریشن داده برای تصحیح مقادیر موجود در جدول `WorkoutProfile`.

### Phase B3: Filter Engine Architecture & Safety Guards
- [x] اصلاح `exerciseFilter.js`:
  - فقط `mobility` به عنوان گرم کردن عمومی.
  - پیاده‌سازی سطل‌های سه‌گانه مبتنی بر نقش حرکت (گرم کردن با mobility، سرد کردن با flexibility، بخش اصلی با مابقی دسته‌ها).
  - پیاده‌سازی فیلتر تجهیزات با منطق `some` (یا) به همراه `ALWAYS_AVAILABLE = new Set(['none', 'bodyweight'])`.
  - پیاده‌سازی آلیاس‌های آسیب (`low_back_disc` -> `lower_back`، `neck_disc` -> `neck`).
  - افزودن گارد ایمنی پرتاب خطای ۴۲۲ در صورت خالی بودن سطل‌ها.
- [x] در UseCase ایجاد/تولید برنامه، جلوگیری از تولید برنامه برای شرایط پزشکی با `requiresReferral: true` و برگرداندن خطای مناسب.

### Phase B4: Numerical Integration Testing
- [x] نوشتن تست‌های جامع در `tests/unit/workout/exerciseFilter.test.js` بر اساس معیارهای عددی معین‌شده.
- [x] اجرای تست‌ها با Jest و اطمینان از پوشش بالای ۹۰٪ و عدم ایجاد رگرسیون در سایر بخش‌های سیستم.
