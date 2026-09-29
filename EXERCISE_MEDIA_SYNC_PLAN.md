# نقشه راه جامع دریافت و اتصال رسانه (GIF / ویدیو) به حرکات ورزشی فیت‌شو
> **منبع مرجع داده‌ها:** [ExerciseDB Open-Source API](https://oss.exercisedb.dev)  
> **تعداد حرکات هدف در فیت‌شو:** ۵۴۲ حرکت  
> **موقعیت فعلی داده‌ها:** [seedExercises.js](file:///mnt/D/projects/mine/fitSho/fitsho-backend/prisma/seedExercises.js) و جدول `Exercise` در PostgreSQL

---

## 📌 وضعیت کلی پروژه و اهداف
در حال حاضر دیتابیس تمرینات فیت‌شو دارای **۵۴۲ حرکت** جامع با پارامترهای پیشرفته آناتومیک و تخصصی است که در فاز فعلی فاقد `gifUrl` هستند.  
هدف این طرح، تطبیق هوشمند (Mapping) حرکات فیت‌شو با بانک رسانه‌ای ۱۵۰۰ حرکتی **ExerciseDB**، ذخیره‌سازی لینک‌های انیمیشن در دیتابیس بک‌اند و فایل سید، و نمایش روان آن‌ها در اپلیکیشن و پنل ادمین می‌باشد.

---

## 🗺️ مراحل اجرایی و Commit Message های استاندارد

```mermaid
flowchart TD
    Phase1["گام ۱: دریافت کامل دیتابیس ExerciseDB<br/>(۱۵۰۰ حرکت مرجع)"] --> Phase2["گام ۲: اسکریپت مپینگ هوشمند<br/>(تطبیق ۵۴۲ حرکت فیت‌شو با مرجع)"]
    Phase2 --> Phase3["گام ۳: اعمال لینک‌های GIF در دیتابیس و Seed<br/>(آپدیت Prisma و دیتابیس لایو)"]
    Phase3 --> Phase4["گام ۴: راستی‌آزمایی و تست در اپ و پنل<br/>(بررسی کش کلاینت و سینک کاتالوگ)"]
    Phase4 -.-> Phase5["گام ۵: انتقال به CDN اختصاصی<br/>(🔴 فعلاً انجام نمی‌شود)"]
```

---

### گام ۱: واکشی و ذخیره داده‌های مرجع از ExerciseDB
- **هدف:** نوشتن اسکریپت واکشی دسته‌جمعی (Batch Pagination) جهت دریافت کامل ۱۵۰۰ حرکت مرجع از اندپوینت `/api/v1/exercises` و ذخیره آن در مسیر `fitsho-backend/scripts/data/exercisedb_dump.json`.
- **فایل‌های ایجاد شده / تغییر یافته:**
  - `fitsho-backend/scripts/fetchExerciseDb.js`
  - `fitsho-backend/scripts/data/exercisedb_dump.json`
- **دستور کامیت پیشنهادی:**
  ```bash
  git add fitsho-backend/scripts/
  git commit -m "feat(workout): add automated script to fetch and cache ExerciseDB catalog"
  ```

---

### گام ۲: توسعه اسکریپت تطبیق و مپینگ هوشمند (Smart Matcher)
- **هدف:** الگوریتم تطبیق نام انگلیسی استخراج‌شده از پرانتز نام فارسی (مثلاً `Barbell Bench Press` از `پرس سینه هالتر (Barbell Bench Press)`) و فیلد `key` با کلیدها و نام‌های دیتابیس ExerciseDB به همراه نرمال‌سازی کلمات و فازی مچینگ برای دستیابی به حداکثر درصد تطبیق.
- **خروجی:** تولید گزارش تطبیق شامل تعداد حرکات متصل‌شده و لیست حرکات استثنا (در صورت وجود).
- **فایل‌های ایجاد شده / تغییر یافته:**
  - `fitsho-backend/scripts/mapExercisesToGifs.js`
  - `fitsho-backend/scripts/data/exercise_media_mapping.json`
- **دستور کامیت پیشنهادی:**
  ```bash
  git add fitsho-backend/scripts/mapExercisesToGifs.js fitsho-backend/scripts/data/
  git commit -m "feat(workout): implement intelligent exercise name matcher for ExerciseDB media"
  ```

---

### گام ۳: تزریق آدرس‌های GIF به دیتابیس و فایل سید
- **هدف:**
  1. آپدیت فیلد `gifUrl` در فایل `prisma/seedExercises.js` تا در هر بار اجرای دستور سید، داده‌ها کامل باشند.
  2. اجرای اسکریپت به‌روزرسانی مستقیم روی جدول `Exercise` در دیتابیس بدون پاک شدن داده‌ها یا نیاز به ریست کامل دیتابیس.
- **فایل‌های ایجاد شده / تغییر یافته:**
  - `fitsho-backend/prisma/seedExercises.js`
  - `fitsho-backend/scripts/updateDatabaseGifs.js`
- **دستور کامیت پیشنهادی:**
  ```bash
  git add fitsho-backend/prisma/seedExercises.js fitsho-backend/scripts/updateDatabaseGifs.js
  git commit -m "feat(workout): populate gifUrl for exercises in seed catalog and active database"
  ```

---

### گام ۴: راستی‌آزمایی و اعتبارسنجی در کلاینت‌ها (Mobile & Admin Panel)
- **هدف:**
  - اجرای تست‌های خودکار بک‌اند (`npm test`) برای تضمین عدم رگرسیون در کنترلرها و کاتالوگ.
  - اعتبارسنجی اندپوینت‌های `/api/v1/exercises` و بازگرداندن فیلد `gifUrl`.
  - اطمینان از عملکرد صحیح مکانیزم کش خودکار تصویر (`cached_network_image`) در اپلیکیشن فلاتر و سینک دیتابیس محلی Hive.
  - تست و بازبینی نمایش گیف‌ها در بخش تمرینات پنل مدیریت (`fitsho-pannel`).
- **دستور کامیت پیشنهادی:**
  ```bash
  git commit -m "test(workout): verify exercise gif streaming, catalog sync and test suite compliance"
  ```

---

### گام ۵: دانلود و مهاجرت فایل‌ها به CDN / Object Storage اختصاصی
> [!IMPORTANT]
> **وضعیت: 🔴 فعلاً انجام نمی‌شود (موکول به آینده)**
- **شرح فاز:** در فازهای آتی، در صورت نیاز به استقلال کامل از سرور مرجع و بالا بردن پایداری دانلود برای کاربران داخل کشور:
  1. اسکریپت دانلود تمام فایل‌های گیف با نام‌گذاری یکتا (`{key}.gif`).
  2. آپلود دسته‌جمعی روی فضای ذخیره‌سازی ابری (S3-compatible مانند لیارا یا ابر آروان).
  3. تغییر دامنه‌ی آدرس‌ها در دیتابیس به آدرس CDN فیت‌شو (مانند `https://cdn.fitsho.ir/media/exercises/{key}.gif`).
- **دستور کامیت در زمان اجرا (آینده):**
  ```bash
  git commit -m "feat(cdn): migrate exercise gif assets to internal object storage and cdn"
  ```

---

## 🚀 نحوه اجرای سریع گام‌های ۱ تا ۳
به محض تأیید، با اجرای دستور زیر این فرایند کلید خواهد خورد:
```bash
node fitsho-backend/scripts/fetchExerciseDb.js && node fitsho-backend/scripts/mapExercisesToGifs.js
```
