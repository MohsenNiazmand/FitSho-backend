import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';
import { getSafetyFloor } from './dietNutritionTargets.js';

/**
 * Recomputes calories = round(4 * proteinG + 4 * carbsG + 9 * fatG) for a meal.
 * Discards AI-reported calories and logs deviation.
 */
export function recomputeMealCalories(meal) {
  if (!meal || typeof meal !== 'object') return meal;
  const p = Number(meal.proteinG) || 0;
  const c = Number(meal.carbsG) || 0;
  const f = Number(meal.fatG) || 0;
  const derived = Math.round(4 * p + 4 * c + 9 * f);

  if (Number.isFinite(meal.calories) && meal.calories !== derived) {
    if (typeof console.debug === 'function') {
      console.debug(
        `[dietPlanNormalizer] Meal "${meal.title}" calories adjusted from stated ${meal.calories} to derived ${derived}`
      );
    }
  }

  meal.calories = derived;
  return meal;
}

/**
 * Recomputes calories from macros for every meal of every day (in place).
 */
export function recomputePlanCalories(plan) {
  if (!plan || !Array.isArray(plan.days)) return plan;
  for (const dayEntry of plan.days) {
    if (!dayEntry?.meals || typeof dayEntry.meals !== 'object') continue;
    for (const slot of MEAL_SLOT_KEYS) {
      const meal = dayEntry.meals[slot];
      if (meal && typeof meal === 'object') recomputeMealCalories(meal);
    }
  }
  return plan;
}

/**
 * Scales an ingredient amount with domain-specific unit rules:
 * - Spices, spoons (قاشق) and glasses (لیوان) remain unchanged.
 * - Grams (گرم) are rounded to the nearest 5.
 * - Pieces/items (عدد, برش, etc.) are rounded to 0.5 (if < 2) or 1.
 */
export function scaleIngredientAmount(amount, unit = '', factor = 1) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return amount;
  }
  if (!Number.isFinite(factor) || factor === 1) {
    return amount;
  }

  const u = String(unit).trim().toLowerCase();

  // Spices and small units that must NOT be scaled
  if (
    u.includes('قاشق') ||
    u.includes('لیوان') ||
    u.includes('پنس') ||
    u.includes('کمی') ||
    u.includes('حبه') ||
    u.includes('شاخه') ||
    u.includes('spoon') ||
    u.includes('glass') ||
    u.includes('cup')
  ) {
    return amount;
  }

  const scaled = amount * factor;

  // Grams: round to nearest 5
  if (u.includes('گرم') || u.includes('gram') || u === 'g') {
    return Math.max(5, Math.round(scaled / 5) * 5);
  }

  // Count / slices / pieces ("عدد", "کف دست", "برش", "تکه", etc.)
  if (
    u.includes('عدد') ||
    u.includes('کف دست') ||
    u.includes('برش') ||
    u.includes('تکه') ||
    u.includes('قطعه') ||
    u.includes('piece') ||
    u.includes('slice')
  ) {
    if (scaled < 2) {
      return Math.max(0.5, Math.round(scaled * 2) / 2);
    }
    return Math.max(1, Math.round(scaled));
  }

  return Math.round(scaled * 10) / 10;
}

/**
 * Scales a single day's meals proportionally to match targetCalories,
 * clamping factor to [0.75, 1.3] and enforcing safety floor.
 */
export function scaleDayMeals(dayEntry, { targetCalories, safetyFloor = 1200 }) {
  if (!dayEntry?.meals || typeof dayEntry.meals !== 'object') {
    return dayEntry;
  }

  const target = Number(targetCalories);
  if (!target || target <= 0) {
    return dayEntry;
  }

  // First, ensure all meal calories are derived from macros
  let dailyTotal = 0;
  for (const slot of MEAL_SLOT_KEYS) {
    const meal = dayEntry.meals[slot];
    if (meal && typeof meal === 'object') {
      recomputeMealCalories(meal);
      dailyTotal += Number(meal.calories) || 0;
    }
  }

  // If already within ±5% and above safety floor, leave it untouched
  const minAllowed = target * 0.95;
  const maxAllowed = target * 1.05;
  if (dailyTotal >= minAllowed && dailyTotal <= maxAllowed && dailyTotal >= safetyFloor) {
    return dayEntry;
  }

  if (dailyTotal <= 0) {
    return dayEntry;
  }

  const rawFactor = target / dailyTotal;

  // If factor is outside [0.75, 1.3], scaling cannot safely repair this day
  if (rawFactor < 0.75 || rawFactor > 1.3) {
    return dayEntry;
  }

  const factor = rawFactor;

  // Never scale below the safety floor
  if (dailyTotal * factor < safetyFloor) {
    return dayEntry;
  }

  // Scale meals macros and ingredients
  for (const slot of MEAL_SLOT_KEYS) {
    const meal = dayEntry.meals[slot];
    if (!meal || typeof meal !== 'object') continue;

    meal.proteinG = Math.max(0, Math.round((Number(meal.proteinG) || 0) * factor));
    meal.carbsG = Math.max(0, Math.round((Number(meal.carbsG) || 0) * factor));
    meal.fatG = Math.max(0, Math.round((Number(meal.fatG) || 0) * factor));
    meal.calories = Math.round(4 * meal.proteinG + 4 * meal.carbsG + 9 * meal.fatG);

    if (Array.isArray(meal.ingredients)) {
      meal.ingredients.forEach((ing) => {
        if (ing && typeof ing.amount === 'number') {
          ing.amount = scaleIngredientAmount(ing.amount, ing.unit, factor);
        }
      });
    }
  }

  return dayEntry;
}

/**
 * Applies proportional scaling fallback to each day of a plan if needed.
 */
export function applyDietPlanScalingFallback({ plan, profile }) {
  if (!plan || !Array.isArray(plan.days) || !profile) {
    return plan;
  }

  const targetCalories = Number(profile.dailyCalorieTarget);
  const safetyFloor = getSafetyFloor(profile.gender);

  for (const dayEntry of plan.days) {
    scaleDayMeals(dayEntry, { targetCalories, safetyFloor });
  }

  return plan;
}
