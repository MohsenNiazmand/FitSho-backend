import { computeBmi } from '../dietProfile/formatDietProfileForApi.js';
import { calculateProteinRange, getSafetyFloor } from './dietNutritionTargets.js';
import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';

/**
 * Validates generated diet plan numbers against profile targets, safety floors,
 * protein ranges, and macro consistency.
 *
 * @param {Object} params
 * @param {Object} params.plan - Normalized weekly diet plan from AI or cache
 * @param {Object} params.profile - User diet profile containing target, gender, weight, etc.
 * @returns {{ ok: boolean, issues: string[] }}
 */
export function validateDietPlanNumbers({ plan, profile }) {
  const issues = [];

  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.days) || plan.days.length !== 7) {
    return {
      ok: false,
      issues: ['برنامه غذایی ساختار معتبری ندارد یا ۷ روزه نیست.'],
    };
  }

  if (!profile || typeof profile !== 'object') {
    return {
      ok: false,
      issues: ['مشخصات کاربر برای اعتبارسنجی برنامه موجود نیست.'],
    };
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
        issues.push(
          `روز ${dayName}: مجموع پروتئین (${Math.round(dayProtein)} گرم) در محدوده هدف (${proteinRange.minG} تا ${proteinRange.maxG} گرم با تلورانس ۱۰٪) قرار ندارد.`
        );
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}
