import {
  recomputeMealCalories,
  scaleIngredientAmount,
  scaleDayMeals,
  applyDietPlanScalingFallback,
} from '../../../src/application/dietPlan/dietPlanNormalizer.js';
import { validDietProfile, validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe('dietPlanNormalizer', () => {
  describe('recomputeMealCalories', () => {
    it('discards stated calories and stores 635 when macros sum to 635 (e.g. stated 747 vs 635)', () => {
      // 4 * 35 + 4 * 65 + 9 * 26 = 140 + 260 + 234 = 634; or 4*35 + 4*70 + 9*23.88 = 635
      // 4 * 40 + 4 * 60 + 9 * 26 = 160 + 240 + 234 = 634
      // 4 * 40 + 4 * 61 + 9 * 25.66 = 635; let's use exact integers: 4*40 + 4*60 + 9*26.11 or:
      // 4*35 + 4*65 + 9*26 = 634; 4*38 + 4*62 + 9*26 = 152 + 248 + 234 = 634;
      // 4*35 + 4*65 + 9*26.11 => 4*35 + 4*66 + 9*25.66 => or 4*30 + 4*70 + 9*26.11
      // If proteinG: 40, carbsG: 62, fatG: 25 => 4*40 + 4*62 + 9*25 = 160 + 248 + 225 = 633
      // If proteinG: 40, carbsG: 62, fatG: 25.22 => 635; with integers:
      // 4*41 + 4*62 + 9*25 = 164 + 248 + 225 = 637
      // 4*35 + 4*65 + 9*26 = 634
      // 4*37 + 4*63 + 9*26 = 148 + 252 + 234 = 634
      // 4*38 + 4*64 + 9*25 = 152 + 256 + 225 = 633
      // 4*39 + 4*65 + 9*24.33 = 635
      // 4*35 + 4*60 + 9*28.33; 4*35 + 4*63 + 9*27 = 140 + 252 + 243 = 635! (exact integer macros!)
      const meal = {
        title: 'شام خوراک ماهی',
        calories: 747, // AI stated 747
        proteinG: 35,
        carbsG: 63,
        fatG: 27, // 4*35 + 4*63 + 9*27 = 140 + 252 + 243 = 635!
      };

      const result = recomputeMealCalories(meal);

      expect(result.calories).toBe(635);
    });
  });

  describe('scaleIngredientAmount', () => {
    it('keeps spoons (قاشق) and glasses (لیوان) and small spices unchanged', () => {
      expect(scaleIngredientAmount(2, 'قاشق غذاخوری', 1.25)).toBe(2);
      expect(scaleIngredientAmount(1, 'قاشق چایخوری', 1.25)).toBe(1);
      expect(scaleIngredientAmount(1, 'لیوان', 1.25)).toBe(1);
      expect(scaleIngredientAmount(1, 'حبه', 1.25)).toBe(1);
    });

    it('rounds grams to nearest 5', () => {
      // 100 * 1.22 = 122 -> 120
      expect(scaleIngredientAmount(100, 'گرم', 1.22)).toBe(120);
      // 100 * 1.24 = 124 -> 125
      expect(scaleIngredientAmount(100, 'گرم', 1.24)).toBe(125);
    });

    it('rounds pieces (عدد) to 0.5 when < 2 and to nearest 1 otherwise', () => {
      // 1 * 1.22 = 1.22 -> 1
      expect(scaleIngredientAmount(1, 'عدد', 1.22)).toBe(1);
      // 1 * 1.3 = 1.3 -> 1.5
      expect(scaleIngredientAmount(1, 'عدد', 1.3)).toBe(1.5);
      // 3 * 1.22 = 3.66 -> 4
      expect(scaleIngredientAmount(3, 'عدد', 1.22)).toBe(4);
    });
  });

  describe('scaleDayMeals', () => {
    it('scales a day at -18% needing factor 1.22 up to target within safe tolerance', () => {
      const plan = clone(validWeeklyPlan);
      const day = plan.days[0];
      // Target is 2000. Set day total to 1640 (-18%)
      // 5 meals: each 328 kcal (p: 20, c: 42, f: 8 => 4*20 + 4*42 + 9*8 = 80 + 168 + 72 = 320 kcal; total = 1600 kcal)
      for (const slot of Object.keys(day.meals)) {
        day.meals[slot].proteinG = 20;
        day.meals[slot].carbsG = 42;
        day.meals[slot].fatG = 8;
        day.meals[slot].calories = 320;
        day.meals[slot].ingredients = [
          { name: 'برنج پخته', amount: 100, unit: 'گرم' },
          { name: 'روغن زیتون', amount: 1, unit: 'قاشق غذاخوری' },
        ];
      }

      // Initial day calories = 1600 (factor needed = 2000 / 1600 = 1.25)
      const scaledDay = scaleDayMeals(day, { targetCalories: 2000, safetyFloor: 1500 });

      let scaledTotal = 0;
      for (const slot of Object.keys(scaledDay.meals)) {
        scaledTotal += scaledDay.meals[slot].calories;
      }

      // Scaled total should now be within ±5% of 2000
      expect(scaledTotal).toBeGreaterThanOrEqual(2000 * 0.95);
      expect(scaledTotal).toBeLessThanOrEqual(2000 * 1.05);

      // Check ingredient scaling: 100g * 1.25 = 125g; oil spoon stays 1
      expect(scaledDay.meals.lunch.ingredients[0].amount).toBe(125);
      expect(scaledDay.meals.lunch.ingredients[1].amount).toBe(1);
    });

    it('rejects a day at -35% (needing factor > 1.3) and leaves it unscaled', () => {
      const plan = clone(validWeeklyPlan);
      const day = plan.days[0];
      // Target is 2000. Set day total to 1300 (-35%, factor = 2000 / 1300 = 1.54 > 1.3)
      for (const slot of Object.keys(day.meals)) {
        day.meals[slot].proteinG = 15;
        day.meals[slot].carbsG = 35;
        day.meals[slot].fatG = 6;
        day.meals[slot].calories = 254; // 5 * 254 = 1270
      }

      const unscaledDay = scaleDayMeals(day, { targetCalories: 2000, safetyFloor: 1500 });

      let total = 0;
      for (const slot of Object.keys(unscaledDay.meals)) {
        total += unscaledDay.meals[slot].calories;
      }

      // Must be left unscaled because factor > 1.3
      expect(total).toBe(1270);
    });

    it('is idempotent: running scaling twice produces the same result', () => {
      const plan = clone(validWeeklyPlan);
      const day = plan.days[0];
      for (const slot of Object.keys(day.meals)) {
        day.meals[slot].proteinG = 22;
        day.meals[slot].carbsG = 45;
        day.meals[slot].fatG = 9;
        day.meals[slot].calories = 349;
      }

      const firstPass = clone(scaleDayMeals(day, { targetCalories: 2000, safetyFloor: 1500 }));
      const secondPass = scaleDayMeals(firstPass, { targetCalories: 2000, safetyFloor: 1500 });

      expect(secondPass).toEqual(firstPass);
    });
  });

  describe('applyDietPlanScalingFallback on full plan', () => {
    it('scales off-target days in a full plan', () => {
      const plan = clone(validWeeklyPlan);
      // Make day 0 off by -18% (1640 kcal)
      for (const slot of Object.keys(plan.days[0].meals)) {
        plan.days[0].meals[slot].proteinG = 21;
        plan.days[0].meals[slot].carbsG = 43;
        plan.days[0].meals[slot].fatG = 8;
        plan.days[0].meals[slot].calories = 328;
      }

      applyDietPlanScalingFallback({ plan, profile: validDietProfile });

      let day0Total = 0;
      for (const slot of Object.keys(plan.days[0].meals)) {
        day0Total += plan.days[0].meals[slot].calories;
      }

      expect(day0Total).toBeGreaterThanOrEqual(2000 * 0.95);
      expect(day0Total).toBeLessThanOrEqual(2000 * 1.05);
    });
  });
});
