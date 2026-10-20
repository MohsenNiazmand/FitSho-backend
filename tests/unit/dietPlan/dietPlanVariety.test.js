import { validateDietPlanVariety } from '../../../src/application/dietPlan/dietPlanValidator.js';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe('validateDietPlanVariety (Phase D4 soft validation)', () => {
  it('returns ok for a clean plan with variety', () => {
    const result = validateDietPlanVariety(validWeeklyPlan);
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('does not count eggs as chicken in the weekly staple check', () => {
    const plan = clone(validWeeklyPlan);
    const mkEgg = (title) => ({ title, description: 'd', ingredients: [{ name: 'تخم‌مرغ', amount: 3, unit: 'عدد' }, { name: 'سبزی', amount: 100, unit: 'گرم' }], calories: 400, proteinG: 26, carbsG: 48, fatG: 11 });
    plan.days.forEach((d, i) => {
      d.meals.lunch = mkEgg(`کوکو ${i}`);
      d.meals.dinner = { ...mkEgg(`املت ${i}`) };
    });
    const issues = validateDietPlanVariety(plan).issues;
    expect(issues.some((x) => x.includes('"مرغ"'))).toBe(false);
    expect(issues.some((x) => x.includes('تخم‌مرغ'))).toBe(true); // 7 days of eggs is still flagged
  });

  it('reports duplicate titles separately in titleIssues and other problems only as soft issues', () => {
    const plan = clone(validWeeklyPlan);
    plan.days[0].meals.lunch.title = 'خوراک تکراری';
    plan.days[1].meals.dinner.title = 'خوراک تکراری';
    const result = validateDietPlanVariety(plan);
    expect(result.titleIssues).toHaveLength(1);

    const clean = validateDietPlanVariety(validWeeklyPlan);
    expect(clean.titleIssues).toEqual([]);
  });

  it('does not flag repeated snack titles but still flags repeated main-meal titles', () => {
    const plan = clone(validWeeklyPlan);
    plan.days[0].meals.morning_snack.title = 'میوه فصل';
    plan.days[3].meals.morning_snack.title = 'میوه فصل';
    expect(validateDietPlanVariety(plan).titleIssues).toEqual([]);
    plan.days[0].meals.dinner.title = 'غذای تکراری';
    plan.days[4].meals.dinner.title = 'غذای تکراری';
    expect(validateDietPlanVariety(plan).titleIssues).toHaveLength(1);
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

  const mk = (title, name) => ({
    title,
    description: 'توضیح',
    ingredients: [{ name, amount: 150, unit: 'گرم' }],
    calories: 400,
    proteinG: 26,
    carbsG: 48,
    fatG: 11,
  });
  const neutralPlan = () => {
    const plan = clone(validWeeklyPlan);
    plan.days.forEach((d, i) => {
      d.meals.lunch = mk(`ناهار ساده ${i}`, 'سالاد');
      d.meals.dinner = mk(`شام ساده ${i}`, 'سوپ سبزیجات');
    });
    return plan;
  };

  it('flags a main staple used in lunch/dinner on more days than its limit (potato > 3 days)', () => {
    const plan = neutralPlan();
    for (let i = 0; i < 4; i++) plan.days[i].meals.lunch = mk(`ناهار سیب‌زمینی ${i}`, 'سیب‌زمینی');
    const result = validateDietPlanVariety(plan);
    expect(result.ok).toBe(false);
    expect(
      result.issues.some((i) => i.includes('محدودیت تنوع هفتگی') && i.includes('سیب‌زمینی') && i.includes('حداکثر مجاز: 3'))
    ).toBe(true);
  });

  it('never flags rice by day count (rice is the Iranian staple, up to every day)', () => {
    const plan = neutralPlan();
    for (let i = 0; i < 7; i++) plan.days[i].meals.lunch = mk(`ناهار برنجی ${i}`, 'برنج');
    expect(validateDietPlanVariety(plan).issues.some((x) => x.includes('"برنج"'))).toBe(false);
  });

  it('uses a stricter limit for pasta (> 2 days)', () => {
    const plan = neutralPlan();
    for (let i = 0; i < 3; i++) plan.days[i].meals.dinner = mk(`شام پاستا ${i}`, 'ماکارونی');
    expect(
      validateDietPlanVariety(plan).issues.some((x) => x.includes('پاستا') && x.includes('حداکثر مجاز: 2'))
    ).toBe(true);
  });

  it('allows bread in up to three meals of a day (breakfast, snack, dinner) but flags four', () => {
    const plan = clone(validWeeklyPlan);
    const withBread = (meal, name) => ({
      ...meal,
      ingredients: [{ name, amount: 60, unit: 'گرم' }, ...meal.ingredients.filter((i) => !i.name.includes('نان'))],
    });
    plan.days[0].meals.breakfast = withBread(plan.days[0].meals.breakfast, 'نان سنگک');
    plan.days[0].meals.dinner = withBread(plan.days[0].meals.dinner, 'نان بربری');
    plan.days[0].meals.lunch = withBread(plan.days[0].meals.lunch, 'نان جو');
    expect(validateDietPlanVariety(plan).issues.some((i) => i.includes('نان در بیش از'))).toBe(false);

    plan.days[0].meals.morning_snack = withBread(plan.days[0].meals.morning_snack, 'نان تست');
    expect(validateDietPlanVariety(plan).issues.some((i) => i.includes('نان در بیش از 3 وعده'))).toBe(true);
  });

  it('does not require a cooked/raw qualifier in ingredient names', () => {
    const plan = clone(validWeeklyPlan);
    plan.days[0].meals.lunch.ingredients = [
      { name: 'برنج قهوه‌ای', amount: 150, unit: 'گرم' },
      { name: 'تن ماهی', amount: 80, unit: 'گرم' },
      { name: 'نخود فرنگی', amount: 60, unit: 'گرم' },
    ];

    const result = validateDietPlanVariety(plan);
    expect(result.issues.some((i) => i.includes('وضعیت پخت'))).toBe(false);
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
