import { validateDietPlanVariety } from '../../../src/application/dietPlan/dietPlanValidator.js';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe('validateDietPlanVariety (Phase D4 soft validation)', () => {
  it('returns ok for a clean plan with variety and cooked weights', () => {
    const result = validateDietPlanVariety(validWeeklyPlan);
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('flags duplicate meal titles across the week', () => {
    const plan = clone(validWeeklyPlan);
    // Use the same dish title on Saturday lunch and Sunday dinner
    plan.days[0].meals.lunch.title = 'خوراک فیله مرغ با سبزیجات';
    plan.days[1].meals.dinner.title = 'خوراک فیله مرغ با سبزیجات';

    const result = validateDietPlanVariety(plan);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('تکرار نام غذا') && i.includes('خوراک فیله مرغ با سبزیجات'))).toBe(true);
  });

  it('flags a main staple used in lunch/dinner on more than 3 days (e.g. rice 4 days)', () => {
    const plan = clone(validWeeklyPlan);
    // Add rice to lunch/dinner on 4 days
    for (let dayIdx = 0; dayIdx < 4; dayIdx++) {
      plan.days[dayIdx].meals.lunch = {
        title: `ناهار روز ${dayIdx}`,
        description: 'توضیح',
        ingredients: [{ name: 'برنج پخته', amount: 150, unit: 'گرم' }],
        calories: 400,
        proteinG: 26,
        carbsG: 48,
        fatG: 11,
      };
    }

    const result = validateDietPlanVariety(plan);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('محدودیت تنوع هفتگی') && i.includes('برنج'))).toBe(true);
  });

  it('flags more than one bread ingredient in a single day', () => {
    const plan = clone(validWeeklyPlan);
    // Two bread ingredients in the same day (breakfast and dinner)
    plan.days[0].meals.breakfast.ingredients = [
      { name: 'نان سنگک', amount: 60, unit: 'گرم' },
      { name: 'پنیر', amount: 30, unit: 'گرم' },
    ];
    plan.days[0].meals.dinner.ingredients = [
      { name: 'نان بربری', amount: 60, unit: 'گرم' },
      { name: 'خوراک لوبیا', amount: 200, unit: 'گرم' },
    ];

    const result = validateDietPlanVariety(plan);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('بیش از یک مورد نان در طول یک روز'))).toBe(true);
  });

  it('flags an ingredient in grams without "پخته" for cooked foods (e.g. raw rice/meat/beans)', () => {
    const plan = clone(validWeeklyPlan);
    plan.days[0].meals.lunch.ingredients = [
      { name: 'برنج قهوه‌ای', amount: 150, unit: 'گرم' }, // Missing 'پخته'
    ];

    const result = validateDietPlanVariety(plan);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('وضعیت پخت (مانند «پخته»)') && i.includes('برنج قهوه‌ای'))).toBe(true);
  });

  it('flags brown rice in traditional Iranian chelo dishes', () => {
    const plan = clone(validWeeklyPlan);
    plan.days[0].meals.lunch.title = 'زرشک پلو با مرغ';
    plan.days[0].meals.lunch.ingredients = [
      { name: 'برنج قهوه‌ای پخته', amount: 150, unit: 'گرم' },
      { name: 'مرغ پخته', amount: 150, unit: 'گرم' },
    ];

    const result = validateDietPlanVariety(plan);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.includes('برنج قهوه‌ای') && i.includes('زرشک پلو با مرغ'))).toBe(true);
  });
});
