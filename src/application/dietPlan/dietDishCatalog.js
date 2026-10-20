/**
 * Common Iranian dishes per (main carbohydrate, main protein) combination of the weekly skeleton,
 * and common snacks. They are suggestions put in the prompt so the model prefers familiar
 * traditional dishes over generic "خوراک X با Y" titles. Every suggestion is filtered against the
 * user's restrictions in code before it reaches the prompt.
 *
 * Entries for the `fish` protein carry `seafood: 'fish' | 'shrimp'` so a fish allergy keeps only
 * shrimp dishes and a shrimp allergy keeps only fish dishes.
 */

const d = (name, extra = {}) => ({ name, ...extra });

export const DISH_CATALOG = {
  'rice:meat': [
    d('قرمه‌سبزی'), d('خورش قیمه'), d('خورش کرفس با گوشت'), d('خورش بادمجان با گوشت'), d('خورش بامیه با گوشت'),
    d('خورش کدو با گوشت'), d('چلوکباب برگ یا کوبیده'), d('لوبیاپلو با گوشت'), d('خورش هویج با گوشت'), d('قیمه نثار'),
  ],
  'rice:chicken': [
    d('زرشک‌پلو با مرغ'), d('خورش فسنجان'), d('خورش هویج با مرغ'), d('جوجه‌کباب با برنج'), d('خورش کرفس با مرغ'),
    d('خورش بادمجان با مرغ'), d('مرغ پلو'), d('خورش کدو با مرغ'), d('خورش قیمه با مرغ'),
  ],
  'rice:legumes': [d('عدس‌پلو'), d('لوبیاپلو'), d('باقالی‌پلو'), d('ماش‌پلو'), d('کته عدس'), d('خورش قیمه با لپه')],
  'rice:fish': [
    d('سبزی‌پلو با ماهی', { seafood: 'fish' }), d('ماهی شکم‌پر با برنج', { seafood: 'fish' }), d('ماهی سرخ‌شده با کته', { seafood: 'fish' }),
    d('قلیه ماهی با برنج', { seafood: 'fish' }), d('میگو پلو', { seafood: 'shrimp' }), d('قلیه میگو با برنج', { seafood: 'shrimp' }),
  ],
  'potato:meat': [
    d('آبگوشت (دیزی)'), d('خوراک گوشت و سیب‌زمینی تنوری'), d('کتلت گوشت و سیب‌زمینی'), d('کوفته سیب‌زمینی'), d('خوراک گوشت و سیب‌زمینی'),
  ],
  'potato:chicken': [d('مرغ تنوری با سیب‌زمینی'), d('خوراک مرغ و سیب‌زمینی'), d('کتلت مرغ و سیب‌زمینی'), d('کباب‌تابه‌ای مرغ و سیب‌زمینی')],
  'potato:legumes': [d('خوراک لوبیا و سیب‌زمینی'), d('کتلت عدس و سیب‌زمینی'), d('خوراک نخود و سیب‌زمینی'), d('آبگوشت نخود و لوبیا')],
  'potato:egg': [d('کوکو سیب‌زمینی'), d('املت سیب‌زمینی'), d('نیمرو با سیب‌زمینی')],
  'potato:fish': [
    d('ماهی و سیب‌زمینی تنوری', { seafood: 'fish' }), d('خوراک ماهی و سیب‌زمینی', { seafood: 'fish' }),
    d('خوراک میگو و سیب‌زمینی', { seafood: 'shrimp' }),
  ],
  'pasta:chicken': [d('ماکارونی با مرغ و قارچ'), d('ماکارونی با سس مرغ و گوجه')],
  'pasta:meat': [d('ماکارونی با سس گوشت'), d('ماکارونی با گوشت چرخ‌کرده و قارچ')],
  'barley:chicken': [d('سوپ جو با مرغ'), d('آش جو با مرغ'), d('خوراک بلغور با مرغ')],
  'barley:meat': [d('آش جو با گوشت'), d('سوپ جو با گوشت'), d('خوراک گوشت و بلغور'), d('حلیم گوشت')],
  'barley:legumes': [d('آش جو'), d('سوپ جو با عدس'), d('آش رشته'), d('آش ماش')],
  'bread:egg': [d('کوکو سبزی با نان'), d('میرزاقاسمی با نان'), d('املت اسفناج با نان'), d('نیمرو با گوجه و نان'), d('ساندویچ تخم‌مرغ و سبزیجات')],
  'bread:legumes': [d('عدسی با نان'), d('خوراک لوبیا چیتی با نان'), d('خوراک نخود با نان'), d('بادمجان و نخود با نان')],
  'bread:chicken': [d('ساندویچ مرغ و سبزیجات'), d('جوجه‌کباب با نان'), d('کتلت مرغ با نان')],
  'veggie:meat': [d('کباب برگ با سالاد'), d('کباب‌تابه‌ای با سبزیجات'), d('کوبیده با سبزیجات کبابی')],
  'veggie:chicken': [d('جوجه‌کباب با سبزیجات کبابی'), d('سالاد مرغ'), d('مرغ گریل با سالاد')],
  'veggie:legumes': [d('سالاد لوبیا'), d('خوراک عدس با سبزیجات')],
  'veggie:egg': [d('میرزاقاسمی'), d('کوکو سبزی'), d('املت سبزیجات')],
  'veggie:fish': [
    d('ماهی گریل با سالاد', { seafood: 'fish' }), d('ماهی تنوری با سبزیجات', { seafood: 'fish' }), d('میگو با سبزیجات', { seafood: 'shrimp' }),
  ],
};

/** Snack suggestions. `tags` reference restriction ids that make a snack unsuitable. */
export const SNACK_CATALOG = [
  { id: 'dried_fruit_nuts', label: 'آجیل و خشکبار (گردو، بادام، پسته، کشمش، توت خشک)', tags: ['nuts', 'peanut'], protein: 'medium' },
  { id: 'fruit', label: 'میوه‌ی فصل (سیب، پرتقال، موز، انگور)', tags: [] },
  { id: 'dates_walnut', label: 'خرما و گردو', tags: ['nuts'] },
  { id: 'yogurt_cucumber', label: 'ماست و خیار یا ماست و میوه', tags: ['dairy'], protein: 'high' },
  { id: 'bread_cheese_walnut', label: 'نان، پنیر و گردو', tags: ['gluten', 'dairy', 'nuts'], protein: 'high' },
  { id: 'milk_banana', label: 'شیر و موز یا اسموتی میوه', tags: ['dairy'], protein: 'high' },
  { id: 'peanut_butter', label: 'کره‌ی بادام‌زمینی با موز یا سیب', tags: ['peanut'], protein: 'high' },
  { id: 'dried_fig', label: 'انجیر خشک، انجیر و پسته یا برگه‌ی میوه', tags: ['nuts'] },
  { id: 'hummus_veg', label: 'سبزیجات خرد‌شده با حمص یا لوبیا', tags: ['legumes', 'sesame'], protein: 'high' },
  { id: 'rice_cake', label: 'کیک برنجی یا نان برنجی با عسل', tags: [] },
];
