import { validateDietPlanNumbers } from '../../../src/application/dietPlan/dietPlanValidator.js';
import { validDietProfile, validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe('validateDietPlanNumbers', () => {
  it('returns ok for a valid plan matching profile targets', () => {
    const result = validateDietPlanNumbers({
      plan: validWeeklyPlan,
      profile: validDietProfile,
    });

    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('flags an issue when day total is 18% below target (-18% real sample finding)', () => {
    const plan = clone(validWeeklyPlan);
    // User target is 2000 kcal. 18% below is 1640 kcal.
    plan.days[0].meals.dinner.calories = 40;
    plan.days[0].meals.dinner.proteinG = 2;
    plan.days[0].meals.dinner.carbsG = 4;
    plan.days[0].meals.dinner.fatG = 1;

    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('بیش از ۵٪ تفاوت دارد') || i.includes('مجموع کالری'))).toBe(true);
  });

  it('accepts a plan within +4% of target', () => {
    const plan = clone(validWeeklyPlan);
    // Target 2000, +4% is 2080 kcal.
    plan.days[0].meals.dinner.calories = 480;
    plan.days[0].meals.dinner.proteinG = 26;
    plan.days[0].meals.dinner.carbsG = 65;
    plan.days[0].meals.dinner.fatG = 12;

    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });

    expect(result.ok).toBe(true);
  });

  it('flags an issue when day total is below the safety floor regardless of tolerance', () => {
    const lowTargetProfile = {
      ...validDietProfile,
      gender: 'male', // male safety floor is 1500
      dailyCalorieTarget: 1500,
    };
    const plan = clone(validWeeklyPlan);
    // Set all meals to 280 kcal => 5 * 280 = 1400 kcal (below 1500 floor, even if within -7%)
    for (const slot of Object.keys(plan.days[0].meals)) {
      plan.days[0].meals[slot].calories = 280;
      plan.days[0].meals[slot].proteinG = 25;
      plan.days[0].meals[slot].carbsG = 30;
      plan.days[0].meals[slot].fatG = 6;
    }

    const result = validateDietPlanNumbers({ plan, profile: lowTargetProfile });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('کمتر از حداقل ایمنی مجاز (1500 کیلوکالری)'))).toBe(true);
  });

  it('reports protein outside the goal range as a soft issue that does not fail validation', () => {
    const plan = clone(validWeeklyPlan);
    // validDietProfile: weight 75kg, weight_loss -> 1.6-2.0 g/kg = 120-150g protein.
    // Set each meal to 10g protein => 5 * 10 = 50g protein (< 120 * 0.9 = 108g)
    for (const slot of Object.keys(plan.days[1].meals)) {
      plan.days[1].meals[slot].proteinG = 10;
      plan.days[1].meals[slot].carbsG = 64;
      plan.days[1].meals[slot].fatG = 11;
      plan.days[1].meals[slot].calories = 400; // 4*10 + 4*64 + 9*11 = 40 + 256 + 99 = 395
    }

    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });

    expect(result.softIssues.some((i) => i.includes('مجموع پروتئین'))).toBe(true);
    expect(result.issues.some((i) => i.includes('مجموع پروتئین'))).toBe(true);
    expect(result.hardIssues.some((i) => i.includes('مجموع پروتئین'))).toBe(false);
  });

  it('reports a day with more than 35% of calories from fat as a soft issue', () => {
    const plan = clone(validWeeklyPlan);
    for (const slot of Object.keys(plan.days[2].meals)) {
      const m = plan.days[2].meals[slot];
      m.fatG = 40;
      m.proteinG = 20;
      m.carbsG = 15;
      m.calories = 4 * 20 + 4 * 15 + 9 * 40;
    }
    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });
    expect(result.softIssues.some((i) => i.includes('سهم چربی'))).toBe(true);
    expect(result.hardIssues.some((i) => i.includes('سهم چربی'))).toBe(false);
  });

  it('tolerates a fat share up to 40% of calories', () => {
    const plan = clone(validWeeklyPlan);
    for (const slot of Object.keys(plan.days[2].meals)) {
      const m = plan.days[2].meals[slot];
      // ~37% of calories from fat: 20 g P + 40 g C + 22 g F => 80 + 160 + 198 = 438 kcal, fat 45%? keep ~37%
      m.proteinG = 30;
      m.carbsG = 50;
      m.fatG = 22;
      m.calories = 4 * 30 + 4 * 50 + 9 * 22;
    }
    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });
    expect(result.softIssues.some((i) => i.includes('سهم چربی'))).toBe(false);
  });

  it('does not report fat share for a normal plan', () => {
    const result = validateDietPlanNumbers({ plan: clone(validWeeklyPlan), profile: validDietProfile });
    expect(result.softIssues.some((i) => i.includes('سهم چربی'))).toBe(false);
  });

  it('flags an issue when meal has zero or negative macros', () => {
    const plan = clone(validWeeklyPlan);
    plan.days[0].meals.lunch.calories = 0;

    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('صفر/منفی'))).toBe(true);
  });

  it('flags an issue when stated calories differ from 4P+4C+9F by more than 15%', () => {
    const plan = clone(validWeeklyPlan);
    // stated 400, but macros 4*10 + 4*10 + 9*5 = 125 kcal (difference > 15%)
    plan.days[0].meals.lunch.calories = 400;
    plan.days[0].meals.lunch.proteinG = 10;
    plan.days[0].meals.lunch.carbsG = 10;
    plan.days[0].meals.lunch.fatG = 5;

    const result = validateDietPlanNumbers({ plan, profile: validDietProfile });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('بیش از ۱۵٪ مغایرت دارد'))).toBe(true);
  });

  it('handles invalid plan structure or missing profile gracefully', () => {
    expect(validateDietPlanNumbers({ plan: null, profile: validDietProfile }).ok).toBe(false);
    expect(validateDietPlanNumbers({ plan: {}, profile: validDietProfile }).ok).toBe(false);
    expect(validateDietPlanNumbers({ plan: validWeeklyPlan, profile: null }).ok).toBe(false);
  });
});
