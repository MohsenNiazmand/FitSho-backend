import { computeBmi } from '../dietProfile/formatDietProfileForApi.js';
import { calculateProteinRange, getSafetyFloor } from './dietNutritionTargets.js';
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
 * Validates diet plan variety, cooked units, and culinary rules (soft checks).
 * Violations trigger a single AI retry but never cause a 502 on their own.
 *
 * @param {Object} plan - Normalized weekly diet plan
 * @returns {{ ok: boolean, issues: string[] }}
 */
export function validateDietPlanVariety(plan) {
  const issues = [];

  if (!plan || !Array.isArray(plan.days)) {
    return { ok: true, issues: [] };
  }

  // 1. Duplicate meal titles within the week
  const seenTitles = new Map();
  for (const dayEntry of plan.days) {
    if (!dayEntry?.meals) continue;
    for (const slot of MEAL_SLOT_KEYS) {
      const meal = dayEntry.meals[slot];
      if (meal?.title && typeof meal.title === 'string') {
        const title = meal.title.trim();
        if (seenTitles.has(title)) {
          issues.push(
            `تکرار نام غذا در طول هفته: عنوان "${title}" بیش از یک‌بار استفاده شده است (روز ${seenTitles.get(title)} و روز ${dayEntry.day}).`
          );
        } else {
          seenTitles.set(title, dayEntry.day);
        }
      }
    }
  }

  // 2. Main staples used in lunch/dinner on more than 3 days
  for (const staple of DIET_VARIETY_CONFIG.staples) {
    let daysUsed = 0;
    for (const dayEntry of plan.days) {
      const lunch = dayEntry?.meals?.lunch;
      const dinner = dayEntry?.meals?.dinner;
      const mealsToCheck = [lunch, dinner].filter(Boolean);

      const usedInDay = mealsToCheck.some((meal) => {
        const titleMatch = staple.keywords.some((k) => meal.title?.includes(k));
        const ingMatch =
          Array.isArray(meal.ingredients) &&
          meal.ingredients.some((ing) => staple.keywords.some((k) => ing.name?.includes(k)));
        return titleMatch || ingMatch;
      });

      if (usedInDay) {
        daysUsed++;
      }
    }

    if (daysUsed > DIET_VARIETY_CONFIG.maxDaysPerStaple) {
      issues.push(
        `محدودیت تنوع هفتگی: ماده اصلی "${staple.label}" در ناهار/شام ${daysUsed} روز تکرار شده است (حداکثر مجاز: ۳ روز).`
      );
    }
  }

  // 3. More than one bread ingredient in a single day
  // 4. Cooked weight check for grams
  // 5. Brown rice in traditional chelo dishes
  for (const dayEntry of plan.days) {
    const dayName = dayEntry?.day ?? 'نامشخص';
    if (!dayEntry?.meals) continue;

    let breadIngredientsCount = 0;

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

      if (Array.isArray(meal.ingredients)) {
        for (const ing of meal.ingredients) {
          if (!ing || typeof ing !== 'object') continue;

          // Rule 3: Bread ingredients in day
          if (ing.name && ing.name.includes('نان')) {
            breadIngredientsCount++;
          }

          // Rule 4: Cooked weights check when in grams
          const unit = String(ing.unit ?? '').trim().toLowerCase();
          const isGrams = unit.includes('گرم') || unit.includes('gram') || unit === 'g';
          if (isGrams && ing.name) {
            const requiresCooked = DIET_VARIETY_CONFIG.cookedWeightRequiredKeywords.some((k) =>
              ing.name.includes(k)
            );
            if (requiresCooked) {
              const isCooked = DIET_VARIETY_CONFIG.cookedIndicators.some((c) =>
                ing.name.includes(c) || unit.includes(c)
              );
              if (!isCooked) {
                issues.push(
                  `روز ${dayName}، وعده ${slot}: ماده "${ing.name}" بر حسب گرم وزن شده اما وضعیت پخت (مانند «پخته») قید نشده است.`
                );
              }
            }
          }
        }
      }
    }

    if (breadIngredientsCount > 1) {
      issues.push(
        `روز ${dayName}: بیش از یک مورد نان در طول یک روز استفاده شده است (${breadIngredientsCount} بار).`
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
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
