/**
 * Configurable word lists and rules for diet variety and unit checks (Phase D4).
 */

export const DIET_VARIETY_CONFIG = {
  // Rice is the Iranian staple: it may appear almost every day (limit 7 = never flagged by day count).
  // Main staples and main proteins tracked for lunch and dinner. With only 14 main meals a week,
  // a flat limit of 3 days per category is not satisfiable, so each category has its own limit.
  defaultMaxDaysPerStaple: 4,

  // Bread is a side item, so it is not tracked as a weekly staple; it is only limited per day.
  // A day is flagged when bread appears in more than this many meals.
  maxBreadMealsPerDay: 3,

  staples: [
    { id: 'rice', label: 'برنج', keywords: ['برنج', 'پلو', 'چلو'], maxDays: 7 },
    { id: 'pasta', label: 'پاستا و ماکارونی', keywords: ['ماکارونی', 'پاستا', 'نودل', 'اسپاگتی'], maxDays: 2 },
    { id: 'potato', label: 'سیب‌زمینی', keywords: ['سیب‌زمینی', 'سیب زمینی'], maxDays: 3 },
    { id: 'chicken', label: 'مرغ', keywords: ['مرغ', 'جوجه'], maxDays: 5 },
    { id: 'meat', label: 'گوشت قرمز', keywords: ['گوشت', 'گوساله', 'گوسفند', 'ماهیچه', 'چرخ‌کرده', 'چرخ کرده', 'استیک'], maxDays: 3 },
    { id: 'fish', label: 'ماهی و غذاهای دریایی', keywords: ['ماهی', 'میگو', 'تن ماهی'], maxDays: 3 },
    { id: 'egg', label: 'تخم‌مرغ', keywords: ['تخم‌مرغ', 'تخم مرغ'], maxDays: 3 },
    { id: 'legumes', label: 'حبوبات', keywords: ['عدس', 'لوبیا', 'نخود', 'لپه'], maxDays: 4 },
  ],

  // Traditional Iranian chelo/polo dishes that should use white/Iranian rice, not brown rice
  cheloDishesKeywords: ['چلو', 'زرشک پلو', 'باقالی پلو', 'کباب', 'خورشت', 'قورمه سبزی', 'قیمه'],

  brownRiceKeywords: ['قهوه‌ای', 'قهوه ای'],
};
