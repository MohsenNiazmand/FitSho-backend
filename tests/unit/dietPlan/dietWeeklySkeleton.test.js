import {
  buildWeeklyDietSkeleton,
  formatWeeklySkeletonForPrompt,
  SKELETON_CARBS,
  SKELETON_PROTEINS,
} from '../../../src/application/dietPlan/dietWeeklySkeleton.js';
import { DietPlanPromptBuilder } from '../../../src/application/dietPlan/DietPlanPromptBuilder.js';
import { DIET_VARIETY_CONFIG } from '../../../src/application/dietPlan/dietVarietyConfig.js';
import { DISH_CATALOG } from '../../../src/application/dietPlan/dietDishCatalog.js';
import { WEEK_DAYS } from '../../../src/application/dietPlan/dietPlanConfig.js';

function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const allMain = ['breakfast', 'lunch', 'dinner'];
const count = (days, slotKeys, field, id) =>
  days.filter((d) => slotKeys.some((s) => d[s]?.[field] === id)).length;

describe('buildWeeklyDietSkeleton', () => {
  it('produces 7 days with lunch, dinner and a breakfast style', () => {
    const sk = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(1) });
    expect(sk.days.map((d) => d.day)).toEqual(WEEK_DAYS);
    for (const d of sk.days) {
      expect(d.lunch.carb).toBeTruthy();
      expect(d.lunch.protein).toBeTruthy();
      expect(d.dinner.carb).toBeTruthy();
      expect(d.breakfast).toBeTruthy();
    }
  });

  it('is deterministic for the same seed and varies across seeds', () => {
    const a = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(7) });
    const b = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(7) });
    const c = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(8) });
    expect(a.days).toEqual(b.days);
    expect(JSON.stringify(a.days)).not.toEqual(JSON.stringify(c.days));
  });

  it('respects weekly caps, same-day distinctness and the validator limits for 200 random seeds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { days } = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(seed) });
      const main = ['lunch', 'dinner'];

      for (const carb of SKELETON_CARBS.filter((c) => !c.optional)) {
        expect(count(days, main, 'carb', carb.id)).toBeLessThanOrEqual(carb.max);
      }
      for (const protein of SKELETON_PROTEINS) {
        expect(count(days, main, 'protein', protein.id)).toBeLessThanOrEqual(protein.max);
      }
      for (const d of days) {
        expect(d.lunch.carb).not.toBe(d.dinner.carb);
        expect(d.lunch.protein).not.toBe(d.dinner.protein);
        if (d.breakfast === 'egg_dish') {
          expect(d.lunch.protein).not.toBe('egg');
          expect(d.dinner.protein).not.toBe('egg');
        }
      }
      // Every pair must be a compatible combination (e.g. no pasta with fish).
      for (const d of days) {
        for (const s of main) {
          const carb = SKELETON_CARBS.find((c) => c.id === d[s].carb);
          expect(carb.proteins).toContain(d[s].protein);
        }
      }
    }
  });

  it('keeps skeleton caps within the validator weekly staple limits', () => {
    const limitOf = (id) => DIET_VARIETY_CONFIG.staples.find((s) => s.id === id)?.maxDays;
    const mapping = {
      rice: SKELETON_CARBS.find((c) => c.id === 'rice').max,
      pasta: SKELETON_CARBS.find((c) => c.id === 'pasta').max,
      potato: SKELETON_CARBS.find((c) => c.id === 'potato').max,
      chicken: SKELETON_PROTEINS.find((p) => p.id === 'chicken').max,
      meat: SKELETON_PROTEINS.find((p) => p.id === 'meat').max,
      fish: SKELETON_PROTEINS.find((p) => p.id === 'fish').max,
      legumes: SKELETON_PROTEINS.find((p) => p.id === 'legumes').max,
      egg: SKELETON_PROTEINS.find((p) => p.id === 'egg').max,
    };
    for (const [id, cap] of Object.entries(mapping)) {
      expect(limitOf(id)).toBeDefined();
      expect(cap).toBeLessThanOrEqual(limitOf(id));
    }
  });

  it('makes rice the most frequent staple (Iranian diet) without exceeding one rice meal per day', () => {
    const riceDaysTotal = [];
    for (let seed = 1; seed <= 100; seed++) {
      const { days } = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(seed) });
      const riceMeals = days.flatMap((d) => [d.lunch.carb, d.dinner.carb]).filter((c) => c === 'rice').length;
      const otherCounts = SKELETON_CARBS.filter((c) => c.id !== 'rice' && !c.optional).map((c) =>
        days.flatMap((d) => [d.lunch.carb, d.dinner.carb]).filter((x) => x === c.id).length
      );
      expect(riceMeals).toBeGreaterThanOrEqual(6);
      expect(riceMeals).toBeLessThanOrEqual(7);
      expect(riceMeals).toBeGreaterThan(Math.max(...otherCounts));
      for (const d of days) expect(d.lunch.carb === 'rice' && d.dinner.carb === 'rice').toBe(false);
      riceDaysTotal.push(riceMeals);
      expect(count(days, ['lunch', 'dinner'], 'protein', 'meat')).toBeLessThanOrEqual(3);
    }
    expect(riceDaysTotal.reduce((a, b) => a + b, 0) / riceDaysTotal.length).toBeGreaterThanOrEqual(6.3);
  });

  it('does not repeat the same protein or carb in the same slot on consecutive days', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { days } = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(seed) });
      for (let i = 1; i < days.length; i++) {
        for (const s of ['lunch', 'dinner']) {
          expect(days[i][s].protein === days[i - 1][s].protein && days[i][s].carb === days[i - 1][s].carb).toBe(false);
        }
        expect(days[i].breakfast).not.toBe(days[i - 1].breakfast);
      }
    }
  });

  it('never repeats the same protein in two consecutive main meals (dinner then next lunch included)', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { days } = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(seed) });
      const sequence = days.flatMap((d) => [d.lunch, d.dinner]);
      for (let i = 1; i < sequence.length; i++) {
        expect(sequence[i].protein).not.toBe(sequence[i - 1].protein);
        if (sequence[i].carb !== 'rice') expect(sequence[i].carb).not.toBe(sequence[i - 1].carb);
      }
    }
  });

  it('handles only-lunch and no-main-meal slot configurations', () => {
    const lunchOnly = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: ['lunch'], rng: seededRng(3) });
    expect(lunchOnly.days.every((d) => d.lunch && !d.dinner && !d.breakfast)).toBe(true);

    const snacksOnly = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: ['morning_snack'], rng: seededRng(3) });
    expect(snacksOnly.days.every((d) => !d.lunch && !d.dinner)).toBe(true);
    expect(formatWeeklySkeletonForPrompt(snacksOnly)).toContain('شنبه');
  });

  describe('dietary preferences', () => {
    const proteinsUsed = (sk) => new Set(sk.days.flatMap((d) => [d.lunch?.protein, d.dinner?.protein]));
    const carbsUsed = (sk) => new Set(sk.days.flatMap((d) => [d.lunch?.carb, d.dinner?.carb]));

    it('vegan: only legumes as protein, no egg breakfast', () => {
      const sk = buildWeeklyDietSkeleton({ profile: { dietaryPreferences: ['vegan'] }, enabledSlots: allMain, rng: seededRng(5) });
      expect([...proteinsUsed(sk)]).toEqual(['legumes']);
      expect(sk.days.some((d) => d.breakfast === 'egg_dish')).toBe(false);
    });

    it('vegetarian: only legumes and eggs', () => {
      const sk = buildWeeklyDietSkeleton({ profile: { dietaryPreferences: ['vegetarian'] }, enabledSlots: allMain, rng: seededRng(5) });
      for (const p of proteinsUsed(sk)) expect(['legumes', 'egg']).toContain(p);
    });

    it('gluten free: no pasta, barley or bread dishes', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const sk = buildWeeklyDietSkeleton({ profile: { dietaryPreferences: ['gluten_free'] }, enabledSlots: allMain, rng: seededRng(seed) });
        for (const c of carbsUsed(sk)) expect(['pasta', 'barley', 'bread']).not.toContain(c);
        expect(sk.days.some((d) => ['bread_cheese', 'pancake'].includes(d.breakfast))).toBe(false);
      }
    });

    it('low carb / keto: vegetables dominate and rice stays rare', () => {
      const sk = buildWeeklyDietSkeleton({ profile: { dietaryPreferences: ['keto'] }, enabledSlots: allMain, rng: seededRng(9) });
      const vegDays = sk.days.filter((d) => d.lunch.carb === 'veggie' || d.dinner.carb === 'veggie').length;
      expect(vegDays).toBeGreaterThanOrEqual(5);
      expect(sk.days.filter((d) => d.lunch.carb === 'rice' || d.dinner.carb === 'rice').length).toBeLessThanOrEqual(2);
      expect(carbsUsed(sk).has('pasta')).toBe(false);
    });

    it('never throws for combined restrictions', () => {
      expect(() =>
        buildWeeklyDietSkeleton({
          profile: { dietaryPreferences: ['vegan', 'gluten_free', 'keto'] },
          enabledSlots: allMain,
          rng: seededRng(11),
        })
      ).not.toThrow();
    });
  });
});

describe('familiar dish suggestions and snacks', () => {
  const slots5 = ['breakfast', 'lunch', 'dinner', 'morning_snack', 'afternoon_snack'];
  const dishesOf = (sk) => sk.days.flatMap((d) => [...(d.lunch?.dishes ?? []), ...(d.dinner?.dishes ?? [])]);

  it('every catalog key refers to a valid carb/protein pair of the skeleton', () => {
    for (const key of Object.keys(DISH_CATALOG)) {
      const [carbId, proteinId] = key.split(':');
      const carb = SKELETON_CARBS.find((c) => c.id === carbId);
      expect(carb).toBeDefined();
      expect(carb.proteins).toContain(proteinId);
      expect(DISH_CATALOG[key].length).toBeGreaterThan(0);
    }
  });

  it('suggests up to 3 familiar dishes per main meal and shows them in the table', () => {
    const sk = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: slots5, rng: seededRng(4) });
    for (const d of sk.days) {
      expect(d.lunch.dishes.length).toBeGreaterThan(0);
      expect(d.lunch.dishes.length).toBeLessThanOrEqual(3);
    }
    expect(formatWeeklySkeletonForPrompt(sk)).toContain('نمونه غذاهای رایج');
  });

  it('includes classic khoresh/polo dishes over many weeks and avoids repeating suggestions within a week', () => {
    const seen = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const sk = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: slots5, rng: seededRng(seed) });
      dishesOf(sk).forEach((x) => seen.add(x));
      const perWeek = dishesOf(sk);
      expect(new Set(perWeek).size / perWeek.length).toBeGreaterThan(0.7);
    }
    for (const dish of ['قرمه‌سبزی', 'خورش قیمه', 'خورش فسنجان', 'عدس‌پلو', 'خورش بادمجان با گوشت']) {
      expect(seen.has(dish)).toBe(true);
    }
  });

  it('keeps suggestions inside the user restrictions', () => {
    const fishOnly = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'ماهی' }, enabledSlots: slots5, rng: seededRng(2) });
    expect(dishesOf(fishOnly).some((x) => /ماهی(?!چه)|قزل/.test(x))).toBe(false);

    const shrimpOnly = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'میگو' }, enabledSlots: slots5, rng: seededRng(2) });
    expect(dishesOf(shrimpOnly).some((x) => x.includes('میگو'))).toBe(false);

    const gluten = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'گلوتن' }, enabledSlots: slots5, rng: seededRng(2) });
    expect(dishesOf(gluten).some((x) => /ماکارونی|نان|آش جو|سوپ جو|حلیم|ساندویچ|آش رشته/.test(x))).toBe(false);

    const vegan = buildWeeklyDietSkeleton({ profile: { dietaryPreferences: ['vegan'] }, enabledSlots: slots5, rng: seededRng(2) });
    expect(dishesOf(vegan).some((x) => /مرغ|گوشت|ماهی|میگو|تخم|املت|کوکو|نیمرو|کباب/.test(x))).toBe(false);
  });

  it('assigns a different snack to the two snack slots of a day and respects restrictions', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const sk = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: slots5, rng: seededRng(seed) });
      for (const d of sk.days) {
        expect(d.morning_snack).toBeTruthy();
        expect(d.afternoon_snack).toBeTruthy();
        expect(d.morning_snack).not.toBe(d.afternoon_snack);
      }
      for (let i = 1; i < 7; i++) {
        expect(sk.days[i].morning_snack).not.toBe(sk.days[i - 1].morning_snack);
      }
    }
    const dairyFree = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'لاکتوز' }, enabledSlots: slots5, rng: seededRng(3) });
    const snackIds = dairyFree.days.flatMap((d) => [d.morning_snack, d.afternoon_snack]);
    for (const id of ['yogurt_cucumber', 'bread_cheese_walnut', 'milk_banana']) expect(snackIds).not.toContain(id);
  });

  it('gives every day at least one protein-rich snack for muscle gain / exercising users', () => {
    const proteinRich = (id) => ['yogurt_cucumber', 'bread_cheese_walnut', 'milk_banana', 'peanut_butter', 'hummus_veg'].includes(id);
    for (let seed = 1; seed <= 60; seed++) {
      const sk = buildWeeklyDietSkeleton({ profile: { goal: 'muscle_gain', doesExercise: true }, enabledSlots: slots5, rng: seededRng(seed) });
      for (const d of sk.days) expect(proteinRich(d.morning_snack) || proteinRich(d.afternoon_snack)).toBe(true);
    }
  });

  it('protein snack rule respects restrictions (dairy and peanut free still works)', () => {
    const sk = buildWeeklyDietSkeleton({ profile: { goal: 'muscle_gain', allergiesNotes: 'لاکتوز، بادام زمینی' }, enabledSlots: slots5, rng: seededRng(5) });
    for (const d of sk.days) {
      expect(['yogurt_cucumber', 'milk_banana', 'peanut_butter', 'bread_cheese_walnut']).not.toContain(d.morning_snack);
      expect(['yogurt_cucumber', 'milk_banana', 'peanut_butter', 'bread_cheese_walnut']).not.toContain(d.afternoon_snack);
    }
  });

  it('no snack slots enabled -> no snacks in the table', () => {
    const sk = buildWeeklyDietSkeleton({ profile: {}, enabledSlots: allMain, rng: seededRng(1) });
    expect(sk.days.every((d) => !d.morning_snack && !d.afternoon_snack)).toBe(true);
  });
});

describe('weekly skeleton in the diet prompt', () => {
  const profile = {
    age: 26,
    heightCm: 190,
    weightKg: 80,
    gender: 'male',
    goal: 'muscle_gain',
    activityLevel: 'moderate',
    doesExercise: true,
    exerciseType: 'بدنسازی',
    exerciseDaysPerWeek: 5,
    dietaryPreferences: [],
    mealSlots: {
      breakfast: { enabled: true },
      lunch: { enabled: true },
      dinner: { enabled: true },
      morning_snack: { enabled: false },
      afternoon_snack: { enabled: false },
    },
    dailyCalorieTarget: 3187,
  };

  it('adds a binding weekly table and the matching system rule', () => {
    const builder = new DietPlanPromptBuilder(undefined, seededRng(1));
    const { system, user } = builder.build(profile);
    expect(user).toContain('برنامه‌ی هفتگی مواد اصلی');
    for (const label of ['شنبه', 'جمعه']) expect(user).toContain(label);
    expect(user).toContain('کربوهیدرات اصلی');
    expect(user).toContain('پروتئین اصلی');
    expect(system).toContain('برنامه‌ی هفتگی مواد اصلی (الزامی)');
    expect(system).toContain('جایگزین مجاز');
  });

  it('uses the same table for the same builder call and a new one per generation', () => {
    const a = new DietPlanPromptBuilder(undefined, seededRng(1)).build(profile).user;
    const b = new DietPlanPromptBuilder(undefined, seededRng(1)).build(profile).user;
    const c = new DietPlanPromptBuilder(undefined, seededRng(2)).build(profile).user;
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('defaults to a random generator so repeated generations differ', () => {
    const builder = new DietPlanPromptBuilder();
    const tables = new Set(Array.from({ length: 5 }, () => builder.build(profile).user.split('### برنامه‌ی هفتگی')[1]));
    expect(tables.size).toBeGreaterThan(1);
  });
});
