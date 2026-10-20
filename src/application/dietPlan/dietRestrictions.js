import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';

/**
 * Dietary restrictions / allergies: detection from the user's profile (free-text allergy notes and
 * dietary preference ids) and detection of forbidden ingredients inside generated meals.
 *
 * The AI is not trusted with allergies: restrictions shape the weekly skeleton in code, are stated
 * as hard rules in the prompt and every generated meal is checked here (violations are HARD issues).
 * Matching is intentionally conservative (a false positive costs a regeneration, a false negative
 * can hurt someone).
 */

const FA = '\\u0600-\\u06FF';
const NOT_FA_AFTER = `(?![${FA}])`;

export const RESTRICTION_RULES = [
  {
    id: 'fish',
    label: 'ماهی',
    // "غذای دریایی" in the notes means both fish and shellfish; plain "میگو" alone does not mean fish.
    userTerms: [/ماهی/, /قزل/, /سالمون/, /ساردین/, /دریایی/, /سی ?فود/, /seafood/i, /\bfish\b/i],
    planTerms: [/ماهی(?!چه)/, /قزل ?آلا/, /سالمون/, /ساردین/, /خاویار/, /مارماهی/, /\btuna\b/i],
    removeProteins: ['fish'],
  },
  {
    id: 'shellfish',
    label: 'میگو و صدف‌داران',
    userTerms: [/میگو/, /خرچنگ/, /صدف/, /لابستر/, /ماهی مرکب/, /مرکب/, /دریایی/, /سی ?فود/, /seafood/i, /shrimp/i, /shellfish/i],
    planTerms: [/میگو/, /خرچنگ/, /صدف/, /لابستر/, /هشت ?پا/, /اختاپوس/, /مرکب/],
    removeProteins: ['fish'],
  },
  {
    id: 'egg',
    label: 'تخم‌مرغ',
    userTerms: [/تخم/, /\begg/i],
    planTerms: [/تخم ?مرغ/, /تخم ?(بلدرچین|اردک)/, /املت/, /نیمرو/, /کوکو/, /پنکیک/, /املت/],
    removeProteins: ['egg'],
    breakfastTag: 'egg',
  },
  {
    id: 'dairy',
    label: 'لبنیات',
    userTerms: [
      /لبنیات/, /لاکتوز/, new RegExp(`شیر${NOT_FA_AFTER}`), /ماست/, /پنیر/, /دوغ/, /کشک/, /dairy/i, /lactose/i, /\bmilk\b/i,
    ],
    planTerms: [
      new RegExp(`(^|\\s)شیر${NOT_FA_AFTER}`), /شیر ?برنج/, /ماست/, /پنیر/, /دوغ/, /کشک/, /خامه/, /بستنی/, /کره(?! ?(ی )?(بادام|گردو|زمین))/, /کفیر/, /قیماق/,
    ],
    breakfastTag: 'dairy',
  },
  {
    id: 'peanut',
    label: 'بادام‌زمینی',
    userTerms: [/بادام ?زمینی/, /بادوم ?زمینی/, /peanut/i, /آجیل/, /مغزها/],
    planTerms: [/بادام ?زمینی/, /بادوم ?زمینی/, /peanut/i],
    breakfastTag: 'peanut',
  },
  {
    id: 'nuts',
    label: 'آجیل و مغزها',
    userTerms: [/آجیل/, /مغز/, /گردو/, /بادام(?! ?زمینی)/, /فندق/, /پسته/, /فستق/, /\bnuts?\b/i],
    planTerms: [/گردو/, /بادام(?! ?زمینی)/, /فندق/, /پسته/, /فستق/, /آجیل/, /مغز(?! ?(گاو|گوسفند))/, /کاجو/],
    breakfastTag: 'nuts',
  },
  {
    id: 'sesame',
    label: 'کنجد و ارده',
    userTerms: [/کنجد/, /ارده/, /ترخینه/, /sesame/i, /تاهینی/],
    planTerms: [/کنجد/, /ارده/, /ترخینه/, /تاهینی/],
  },
  {
    id: 'gluten',
    label: 'گلوتن (گندم و جو)',
    userTerms: [/گلوتن/, /گندم/, /سلیاک/, /سیلیاک/, /gluten/i, /celiac/i],
    planTerms: [
      new RegExp(`نان${NOT_FA_AFTER}`), /ماکارونی/, /پاستا/, /اسپاگتی/, /نودل/, /آرد/, /گندم/, /حلیم/, new RegExp(`جو${NOT_FA_AFTER}`),
      /بلغور/, /کوسکوس/, /رشته/, /پنکیک/, /ساندویچ/, /کیک/, /بیسکویت/, /شیرینی/, /سمنو/, /تست/,
    ],
    removeCarbs: ['pasta', 'barley', 'bread'],
    breakfastTag: 'gluten',
  },
  {
    id: 'legumes',
    label: 'حبوبات',
    userTerms: [/حبوبات/, /لوبیا/, /عدس/, /نخود/, /سویا/, /باقلا/, /لپه/, /\bsoy/i, /lentil/i, /chickpea/i],
    planTerms: [/لوبیا/, /عدس/, /نخود/, /لپه/, /سویا/, /باقلا/, /باقالی/, /ماش/],
    removeProteins: ['legumes'],
  },
  {
    id: 'chicken',
    label: 'مرغ',
    userTerms: [/مرغ/, /جوجه/, /chicken/i],
    planTerms: [/مرغ/, /جوجه/],
    removeProteins: ['chicken'],
    stripBefore: [/تخم ?مرغ/g],
  },
  {
    id: 'meat',
    label: 'گوشت قرمز',
    userTerms: [/گوشت قرمز/, /گوساله/, /گوسفند/, /\bگاو\b/, /\bbeef\b/i, /\blamb\b/i, /red meat/i],
    planTerms: [/گوشت(?! ?(مرغ|ماهی))/, /گوساله/, /گوسفند/, /ماهیچه/, /کوبیده/, /چرخ ?کرده/, /استیک/, /راسته/],
    removeProteins: ['meat'],
    stripBefore: [/تخم ?مرغ/g],
  },
];

const PREFERENCE_RESTRICTIONS = {
  vegan: ['fish', 'shellfish', 'egg', 'dairy', 'chicken', 'meat'],
  vegetarian: ['fish', 'shellfish', 'chicken', 'meat'],
  dairy_free: ['dairy'],
  gluten_free: ['gluten'],
};

export function normalizeFa(text) {
  return String(text ?? '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Resolves the restriction rule ids that apply to a profile.
 * @returns {{ ids: string[], rules: object[], labels: string[] }}
 */
export function resolveRestrictions(profile = {}) {
  const ids = new Set();

  for (const pref of profile.dietaryPreferences ?? []) {
    for (const id of PREFERENCE_RESTRICTIONS[pref] ?? []) ids.add(id);
  }

  const notes = normalizeFa(profile.allergiesNotes ?? '');
  if (notes) {
    for (const rule of RESTRICTION_RULES) {
      let text = notes;
      for (const strip of rule.stripBefore ?? []) text = text.replace(strip, ' ');
      if (rule.userTerms.some((term) => term.test(text))) ids.add(rule.id);
    }
  }

  const rules = RESTRICTION_RULES.filter((r) => ids.has(r.id));
  return { ids: rules.map((r) => r.id), rules, labels: rules.map((r) => r.label) };
}

function textMatchesRule(rawText, rule) {
  let text = normalizeFa(rawText);
  for (const strip of rule.stripBefore ?? []) text = text.replace(strip, ' ');
  return rule.planTerms.some((term) => term.test(text));
}

/**
 * Finds forbidden ingredients/dish names in one meal.
 * @returns {string[]} human readable (Persian) issues
 */
export function findMealRestrictionViolations(meal, rules, context = '') {
  if (!meal || !rules?.length) return [];
  const issues = [];
  for (const rule of rules) {
    const hits = [];
    if (meal.title && textMatchesRule(meal.title, rule)) hits.push(`عنوان «${meal.title}»`);
    for (const ing of meal.ingredients ?? []) {
      if (ing?.name && textMatchesRule(ing.name, rule)) hits.push(`ماده «${ing.name}»`);
    }
    if (hits.length > 0) {
      issues.push(`${context}محدودیت غذایی کاربر (${rule.label}) رعایت نشده است: ${hits.join('، ')}. این ماده باید کاملاً حذف و با جایگزین مجاز عوض شود.`);
    }
  }
  return issues;
}

/**
 * Checks a whole weekly plan against the profile's restrictions (HARD check).
 * @returns {{ ok: boolean, issues: string[] }}
 */
export function validateDietPlanRestrictions({ plan, profile }) {
  const { rules } = resolveRestrictions(profile);
  if (rules.length === 0 || !plan || !Array.isArray(plan.days)) return { ok: true, issues: [] };

  const issues = [];
  for (const dayEntry of plan.days) {
    if (!dayEntry?.meals) continue;
    for (const slot of MEAL_SLOT_KEYS) {
      const meal = dayEntry.meals[slot];
      issues.push(...findMealRestrictionViolations(meal, rules, `روز ${dayEntry.day}، وعده ${slot}: `));
    }
  }
  return { ok: issues.length === 0, issues };
}

export function formatRestrictionsForPrompt(profile) {
  const { labels } = resolveRestrictions(profile);
  if (labels.length === 0) return null;
  return `⛔ محدودیت‌های سخت و اجباری کاربر (حساسیت/رژیم): ${labels.join('، ')}. هیچ‌یک از این مواد، حتی به مقدار کم یا در سس، سالاد، دسر، میان‌وعده یا نام غذا نباید در هیچ وعده‌ای بیاید. این مورد جان و سلامت کاربر را تهدید می‌کند و بر هر قانون دیگر (از جمله جدول مواد اصلی) اولویت دارد.`;
}
