/**
 * Configurable word lists and rules for diet variety and unit checks (Phase D4).
 */

export const DIET_VARIETY_CONFIG = {
  // Main staples and main proteins tracked for lunch and dinner (at most 3 days per week)
  maxDaysPerStaple: 3,

  staples: [
    { id: 'rice', label: 'برنج', keywords: ['برنج', 'پلو', 'چلو'] },
    { id: 'bread', label: 'نان', keywords: ['نان'] },
    { id: 'pasta', label: 'پاستا و ماکارونی', keywords: ['ماکارونی', 'پاستا', 'نودل', 'اسپاگتی'] },
    { id: 'potato', label: 'سیب‌زمینی', keywords: ['سیب‌زمینی', 'سیب زمینی'] },
    { id: 'chicken', label: 'مرغ', keywords: ['مرغ', 'جوجه'] },
    { id: 'meat', label: 'گوشت قرمز', keywords: ['گوشت', 'گوساله', 'گوسفند', 'چرخ‌کرده', 'چرخ کرده', 'استیک', 'کباب'] },
    { id: 'fish', label: 'ماهی و غذاهای دریایی', keywords: ['ماهی', 'میگو', 'تن ماهی'] },
    { id: 'egg', label: 'تخم‌مرغ', keywords: ['تخم‌مرغ', 'تخم مرغ'] },
    { id: 'legumes', label: 'حبوبات', keywords: ['عدس', 'لوبیا', 'نخود', 'لپه'] },
  ],

  // Ingredients requiring cooked weight specification when measured in grams
  cookedWeightRequiredKeywords: [
    'برنج',
    'پاستا',
    'ماکارونی',
    'عدس',
    'لوبیا',
    'نخود',
    'لپه',
    'گوشت',
    'مرغ',
    'ماهی',
    'میگو',
  ],

  // Words that indicate cooked / prepared status
  cookedIndicators: ['پخته', 'کبابی', 'آب‌پز', 'اب پز', 'آب پز', 'گریل', 'کنسرو', 'بخارپز'],

  // Traditional Iranian chelo/polo dishes that should use white/Iranian rice, not brown rice
  cheloDishesKeywords: ['چلو', 'زرشک پلو', 'باقالی پلو', 'کباب', 'خورشت', 'قورمه سبزی', 'قیمه'],

  brownRiceKeywords: ['قهوه‌ای', 'قهوه ای'],
};
