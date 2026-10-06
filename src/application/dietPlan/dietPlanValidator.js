import { computeBmi } from '../dietProfile/formatDietProfileForApi.js';
import { calculateProteinRange, getSafetyFloor } from './dietNutritionTargets.js';

// Fat above this share of daily calories is reported as a soft issue (prompt target: 20-35%).
const MAX_FAT_SHARE_TOLERATED = 0.4;
import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';
import { DIET_VARIETY_CONFIG } from './dietVarietyConfig.js';

/**
 * Validates generated diet plan numbers against profile targets, safety floors,
 * protein ranges, and macro consistency (hard checks).
 *
 * @param {Object} params
 * @param {Object} params.plan - Normalized weekly diet plan from AI or cache
 * @param {Object} params.profile - User diet profile containing target, gender, weight, etc.
 * @returns {{ ok: boolean, issues: string[], hardIssues: string[], softIssues: string[] }}
 *   `ok` reflects hard issues only (calories, safety floor, invalid values);
 *   protein-range deviations are soft and only appear in `softIssues`/`issues`.
 */
export function validateDietPlanNumbers({ plan, profile }) {
  const issues = [];
  const softIssues = [];

  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.days) || plan.days.length !== 7) {
    const structural = ['برنامه غذایی ساختار معتبری ندارد یا ۷ روزه نیست.'];
    return { ok: false, issues: structural, hardIssues: structural, softIssues: [] };
  }

  if (!profile || typeof profile !== 'object') {
    const missingProfile = ['مشخصات کاربر برای اعتبارسنجی برنامه موجود نیست.'];
    return { ok: false, issues: missingProfile, hardIssues: missingProfile, softIssues: [] };
  }

  const targetCalories = Number(profile.dailyCalorieTarget);
  const safetyFloor = getSafetyFloor(profile.gender);
  const bmi = computeBmi(profile.weightKg, profile.heightCm);
  const proteinRange = calculateProteinRange(profile, bmi, targetCalories);

  for (const dayEntry of plan.days) {
    const dayName = dayEntry?.day ?? 'نامشخص';
    if (!dayEntry?.meals || typeof dayEntry.meals !== 'object') {
      issues.push(`روز ${dayName}: اطلاعات وعده‌ها موجود یا معتبر نیست.`);
      continue;
    }

    let dayCalories = 0;
    let dayProtein = 0;
    let dayFat = 0;

    for (const slot of MEAL_SLOT_KEYS) {
      const meal = dayEntry.meals[slot];
      if (!meal) continue;

      const cal = Number(meal.calories);
      const p = Number(meal.proteinG);
      const c = Number(meal.carbsG);
      const f = Number(meal.fatG);

      if (!Number.isFinite(cal) || cal <= 0 ||
          !Number.isFinite(p) || p < 0 ||
          !Number.isFinite(c) || c < 0 ||
          !Number.isFinite(f) || f < 0) {
        issues.push(`روز ${dayName}، وعده ${slot}: مقادیر کالری یا درشت‌مغذی‌ها نامعتبر یا صفر/منفی است.`);
      } else {
        const macroKcal = 4 * p + 4 * c + 9 * f;
        if (Math.abs(macroKcal - cal) / cal > 0.15) {
          issues.push(
            `روز ${dayName}، وعده ${slot}: کالری ذکر شده (${cal}) با مجموع درشت‌مغذی‌ها (${Math.round(macroKcal)}) بیش از ۱۵٪ مغایرت دارد.`
          );
        }
      }

      dayCalories += Number.isFinite(cal) ? cal : 0;
      dayProtein += Number.isFinite(p) ? p : 0;
      dayFat += Number.isFinite(f) ? f : 0;
    }

    // 1. Check calories against target and safety floor
    if (targetCalories && targetCalories > 0) {
      if (dayCalories < safetyFloor) {
        issues.push(
          `روز ${dayName}: مجموع کالری (${Math.round(dayCalories)}) کمتر از حداقل ایمنی مجاز (${safetyFloor} کیلوکالری) است.`
        );
      } else {
        const minAllowed = targetCalories * 0.95;
        const maxAllowed = targetCalories * 1.05;
        if (dayCalories < minAllowed || dayCalories > maxAllowed) {
          issues.push(
            `روز ${dayName}: مجموع کالری (${Math.round(dayCalories)}) با کالری هدف (${targetCalories}) بیش از ۵٪ تفاوت دارد.`
          );
        }
      }
    }

    // 1b. Fat share of the day's calories (soft): the prompt asks for 20-30%, flag above 40%
    if (dayCalories > 0) {
      const fatShare = (dayFat * 9) / dayCalories;
      if (fatShare > MAX_FAT_SHARE_TOLERATED) {
        softIssues.push(
          `روز ${dayName}: سهم چربی ${Math.round(fatShare * 100)}٪ کالری روز است (هدف ۲۰ تا ۳۵٪). مصرف روغن و چربی را کم کنید و مقدار کربوهیدرات یا پروتئین را بالا ببرید.`
        );
      }
    }

    // 2. Check protein against profile target range (±10% tolerance)
    if (proteinRange) {
      const minProtein = proteinRange.minG * 0.9;
      const maxProtein = proteinRange.maxG * 1.1;
      if (dayProtein < minProtein || dayProtein > maxProtein) {
        softIssues.push(
          `روز ${dayName}: مجموع پروتئین (${Math.round(dayProtein)} گرم) در محدوده هدف (${proteinRange.minG} تا ${proteinRange.maxG} گرم با تلورانس ۱۰٪) قرار ندارد.`
        );
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues: [...issues, ...softIssues],
    hardIssues: issues,
    softIssues,
  };
}

/**
 * Validates diet plan variety and culinary rules (soft checks).
 * Violations never cause a 502 on their own; only duplicate titles trigger a retry.
 *
 * @param {Object} plan - Normalized weekly diet plan
 * @returns {{ ok: boolean, issues: string[], titleIssues: string[] }}
 *   `titleIssues` (duplicate dish names) is the only variety issue worth a regeneration.
 */
export function validateDietPlanVariety(plan) {
  const issues = [];
  const titleIssues = [];

  if (!plan || !Array.isArray(plan.days)) {
    return { ok: true, issues: [], titleIssues: [] };
  }

  // 1. Duplicate main-meal titles within the week
  const seenTitles = new Map();
  for (const dayEntry of plan.days) {
    if (!dayEntry?.meals) continue;
    // Snacks ("میوه فصل", "خرما و گردو") naturally repeat over a week and are not worth a retry.
    for (const slot of ['breakfast', 'lunch', 'dinner']) {
      const meal = dayEntry.meals[slot];
      if (meal?.title && typeof meal.title === 'string') {
        const title = meal.title.trim();
        if (seenTitles.has(title)) {
          const duplicateIssue =
            `تکرار نام غذا در طول هفته: عنوان "${title}" بیش از یک‌بار استفاده شده است (روز ${seenTitles.get(title)} و روز ${dayEntry.day}).`;
          issues.push(duplicateIssue);
          titleIssues.push(duplicateIssue);
        } else {
          seenTitles.set(title, dayEntry.day);
        }
      }
    }
  }

  // 2. Main staples used in lunch/dinner on more days than their per-category limit
  for (const staple of DIET_VARIETY_CONFIG.staples) {
    let daysUsed = 0;
    for (const dayEntry of plan.days) {
      const lunch = dayEntry?.meals?.lunch;
      const dinner = dayEntry?.meals?.dinner;
      const mealsToCheck = [lunch, dinner].filter(Boolean);

      // Eggs ("تخم‌مرغ") contain the word "مرغ" but are not chicken: strip them before matching.
      const clean = (text) => String(text ?? '').replace(/تخم[\s\u200c]*(مرغ|بلدرچین|اردک)/g, ' ');
      // Only the chicken staple needs the egg phrases removed (the egg staple must still see them).
      const prep = (text) => (staple.id === 'chicken' ? clean(text) : String(text ?? ''));
      const usedInDay = mealsToCheck.some((meal) => {
        const titleMatch = staple.keywords.some((k) => prep(meal.title).includes(k));
        const ingMatch =
          Array.isArray(meal.ingredients) &&
          meal.ingredients.some((ing) => staple.keywords.some((k) => prep(ing.name).includes(k)));
        return titleMatch || ingMatch;
      });

      if (usedInDay) {
        daysUsed++;
      }
    }

    const maxDays = staple.maxDays ?? DIET_VARIETY_CONFIG.defaultMaxDaysPerStaple;
    if (daysUsed > maxDays) {
      issues.push(
        `محدودیت تنوع هفتگی: ماده اصلی "${staple.label}" در ناهار/شام ${daysUsed} روز تکرار شده است (حداکثر مجاز: ${maxDays} روز).`
      );
    }
  }

  // 3. Bread in too many meals of a single day
  // 4. Brown rice in traditional chelo dishes
  for (const dayEntry of plan.days) {
    const dayName = dayEntry?.day ?? 'نامشخص';
    if (!dayEntry?.meals) continue;

    let breadMealsCount = 0;

    for (const slot of MEAL_SLOT_KEYS) {
      const meal = dayEntry.meals[slot];
      if (!meal) continue;

      // Rule 5: Chelo dishes with brown rice
      const isChelo = DIET_VARIETY_CONFIG.cheloDishesKeywords.some((k) =>
        meal.title?.includes(k)
      );
      if (isChelo && Array.isArray(meal.ingredients)) {
        const hasBrownRice = meal.ingredients.some((ing) =>
          DIET_VARIETY_CONFIG.brownRiceKeywords.some((b) => ing.name?.includes(b))
        );
        if (hasBrownRice) {
          issues.push(
            `روز ${dayName}، وعده ${slot}: در غذای سنتی "${meal.title}" از برنج قهوه‌ای استفاده شده است؛ برای این غذا برنج سفید ایرانی مناسب است.`
          );
        }
      }

      if (
        Array.isArray(meal.ingredients) &&
        meal.ingredients.some((ing) => typeof ing?.name === 'string' && ing.name.includes('نان'))
      ) {
        breadMealsCount++;
      }

      if (Array.isArray(meal.ingredients)) {
        for (const ing of meal.ingredients) {
          if (!ing || typeof ing !== 'object') continue;

        }
      }
    }

    if (breadMealsCount > DIET_VARIETY_CONFIG.maxBreadMealsPerDay) {
      issues.push(
        `روز ${dayName}: نان در بیش از ${DIET_VARIETY_CONFIG.maxBreadMealsPerDay} وعده‌ی یک روز استفاده شده است (${breadMealsCount} وعده).`
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    titleIssues,
  };
}

/**
 * Combined validator returning hard and soft issues.
 */
export function validateDietPlan({ plan, profile }) {
  const numberValidation = validateDietPlanNumbers({ plan, profile });
  const varietyValidation = validateDietPlanVariety(plan);

  return {
    ok: numberValidation.ok && varietyValidation.ok,
    hardOk: numberValidation.ok,
    softOk: varietyValidation.ok,
    hardIssues: numberValidation.issues,
    softIssues: varietyValidation.issues,
    issues: [...numberValidation.issues, ...varietyValidation.issues],
  };
}
