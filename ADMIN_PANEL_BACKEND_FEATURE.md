# Admin Panel Backend APIs

این سند مراحل توسعه APIهای مورد نیاز برای پروژه پنل مدیریت (`fitsho_pannel`) را در بک‌اند شرح می‌دهد. 

## ساختار و رویکرد
- **معماری:** تمام کدهای مربوط به ادمین باید در پوشه `src/interfaces/http/controllers/admin` و روت‌های مربوطه در `src/interfaces/http/routes/admin` قرار گیرند.
- **تفکیک دسترسی:** استفاده از یک Middleware جدید به نام `requireAdmin` الزامی است.

## قوانین مهم برای AI Agent
۱. **فازبندی اکید:** هر فاز باید به صورت کامل انجام شود و تا تایید کاربر، فاز بعدی شروع نشود.
۲. **کامیت پیام:** در انتهای هر فاز، فقط Commit Message پیشنهاد داده شود و منتظر دستور کاربر بمانید.
۳. **تطبیق با کلاینت:** تغییرات باید دقیقاً نیازهای نوشته شده در `ADMIN_PANEL_FEATURE.md` پروژه پنل را برآورده کنند.

---

## فازهای توسعه (Development Phases)

### Phase B1: Admin Authentication & Role (✅ Done)
**هدف:** ایمن‌سازی پنل و لاگین ادمین.
- **تسک‌ها:**
  - ایجاد ادمین پیش‌فرض (Seeder) در دیتابیس (یا افزودن فیلد `role: 'ADMIN'` به مدل `User` در فایل `schema.prisma`).
  - ایجاد Endpoint جدید `POST /api/v1/admin/auth/login`.
  - ایجاد Middleware `requireAdmin` برای کنترل دسترسی سایر Routeهای این فایل.
- **Commit Message:** `feat(admin): implement admin authentication and middleware`

### Phase B2: Dashboard Analytics APIs (✅ Done)
**هدف:** سرویس‌دهی آمار کلی به داشبورد.
- **تسک‌ها:**
  - ساخت Endpoint `GET /api/v1/admin/dashboard/stats`.
  - اجرای کوئری‌های سریع (Count) با Prisma برای: تعداد کل یوزرها، تعداد برنامه‌های تمرینی تولید شده، تعداد برنامه‌های غذایی، یوزرهای فعال روزانه.
- **Commit Message:** `feat(admin): implement dashboard statistics api`

### Phase B3: Users Management APIs (✅ Done)
**هدف:** لیست کاربران و مدیریت آن‌ها.
- **تسک‌ها:**
  - ساخت Endpoint `GET /api/v1/admin/users` با قابلیت پشتیبانی از صفحه‌بندی (`page`, `limit`) و جستجو (`search`).
  - ساخت Endpoint `GET /api/v1/admin/users/:id` که تمام روابط کلاینت (پروفایل‌های ورزشی/غذایی) را هم برگرداند.
- **Commit Message:** `feat(admin): implement users management api endpoints`

### Phase B4: Exercises Catalog Management APIs (✅ Done)
**هدف:** اجازه ایجاد و ویرایش حرکات به صورت داینامیک از پنل ادمین.
- **تسک‌ها:**
  - ساخت Endpoint `GET /api/v1/admin/exercises`.
  - ساخت Endpoint `POST /api/v1/admin/exercises` برای ایجاد حرکت.
  - ساخت Endpoint `PUT /api/v1/admin/exercises/:id` برای آپدیت حرکت (مثل آپدیت `gifUrl`).
- **Commit Message:** `feat(admin): implement exercise catalog crud apis`

---
*پس از اتمام هر مرحله، تیک (✅ Done) جلوی نام فاز قرار داده شود.*
