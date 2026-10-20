import { jest } from '@jest/globals';
import fs from 'node:fs';
import {
  resolveRestrictions,
  findMealRestrictionViolations,
  validateDietPlanRestrictions,
  formatRestrictionsForPrompt,
} from '../../../src/application/dietPlan/dietRestrictions.js';
import { buildWeeklyDietSkeleton, formatWeeklySkeletonForPrompt } from '../../../src/application/dietPlan/dietWeeklySkeleton.js';
import { DietPlanPromptBuilder } from '../../../src/application/dietPlan/DietPlanPromptBuilder.js';
import { GenerateWeeklyDietPlanUseCase } from '../../../src/application/dietPlan/GenerateWeeklyDietPlanUseCase.js';
import { SwapMealUseCase } from '../../../src/application/dietPlan/SwapMealUseCase.js';
import { ExternalServiceError } from '../../../src/domain/errors/AppError.js';
import { validDietProfile, validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

const readJson = (name) => JSON.parse(fs.readFileSync(new URL(`../../fixtures/dietPlanSamples/${name}`, import.meta.url)));
const clone = (o) => JSON.parse(JSON.stringify(o));
const meal = (title, names) => ({ title, ingredients: names.map((name) => ({ name, amount: 100, unit: 'گرم' })) });
const ids = (profile) => resolveRestrictions(profile).ids;
const violates = (m, id) =>
  findMealRestrictionViolations(m, resolveRestrictions({ allergiesNotes: id }).rules).length > 0;

describe('resolveRestrictions', () => {
  it('detects fish from free-text allergy notes (the real case: "ماهی")', () => {
    expect(ids({ allergiesNotes: 'ماهی' })).toEqual(['fish']);
    expect(ids({ allergiesNotes: 'به میگو و ماهی حساسیت دارم' }).sort()).toEqual(['fish', 'shellfish']);
    expect(ids({ allergiesNotes: 'غذای دریایی' }).sort()).toEqual(['fish', 'shellfish']);
  });

  it('treats fish and shrimp separately: an allergy to one does not forbid the other', () => {
    expect(ids({ allergiesNotes: 'ماهی' })).toEqual(['fish']);
    expect(ids({ allergiesNotes: 'میگو' })).toEqual(['shellfish']);
    expect(ids({ allergiesNotes: 'خرچنگ و صدف' })).toEqual(['shellfish']);
  });

  it('does not confuse eggs with chicken and detects other allergens', () => {
    expect(ids({ allergiesNotes: 'تخم‌مرغ' })).toEqual(['egg']);
    expect(ids({ allergiesNotes: 'مرغ' })).toEqual(['chicken']);
    expect(ids({ allergiesNotes: 'لاکتوز و گلوتن' }).sort()).toEqual(['dairy', 'gluten']);
    expect(ids({ allergiesNotes: 'بادام زمینی' })).toContain('peanut');
    expect(ids({ allergiesNotes: 'ارده' })).toEqual(['sesame']);
  });

  it('maps dietary preferences and ignores empty or unrelated notes', () => {
    expect(ids({ dietaryPreferences: ['vegan'] }).sort()).toEqual(['chicken', 'dairy', 'egg', 'fish', 'meat', 'shellfish']);
    expect(ids({ dietaryPreferences: ['gluten_free'] })).toEqual(['gluten']);
    expect(ids({ allergiesNotes: '' })).toEqual([]);
    expect(ids({ allergiesNotes: 'سالاد شیرازی دوست دارم' })).toEqual([]);
    expect(ids({})).toEqual([]);
  });

  it('normalizes Arabic letters and ZWNJ', () => {
    expect(ids({ allergiesNotes: 'ماهي' })).toEqual(['fish']);
    expect(ids({ allergiesNotes: 'تخم‌مرغ' })).toEqual(['egg']);
  });
});

describe('findMealRestrictionViolations', () => {
  it('flags fish dishes but not lamb shank (ماهیچه)', () => {
    expect(violates(meal('ماهی قزل‌آلا با برنج و سبزیجات', ['ماهی قزل‌آلا', 'برنج']), 'ماهی')).toBe(true);
    expect(violates(meal('تن ماهی با سالاد', ['تن ماهی']), 'ماهی')).toBe(true);
    expect(violates(meal('باقالی‌پلو با ماهیچه', ['ماهیچه گوسفندی', 'برنج']), 'ماهی')).toBe(false);
  });

  it('fish allergy allows shrimp, shrimp allergy allows fish, seafood allergy forbids both', () => {
    const shrimp = meal('خوراک سیب‌زمینی با میگو', ['میگو', 'سیب‌زمینی']);
    const fish = meal('ماهی قزل‌آلا با برنج', ['ماهی قزل‌آلا', 'برنج']);
    expect(violates(shrimp, 'ماهی')).toBe(false);
    expect(violates(fish, 'میگو')).toBe(false);
    expect(violates(shrimp, 'میگو')).toBe(true);
    expect(violates(fish, 'غذای دریایی')).toBe(true);
    expect(violates(shrimp, 'غذای دریایی')).toBe(true);
  });

  it('flags a hidden ingredient even when the title looks safe', () => {
    expect(violates(meal('خوراک سبزیجات', ['سبزیجات', 'سس ماهی']), 'ماهی')).toBe(true);
  });

  it('does not treat Shirazi salad, sweet or peanut butter as dairy', () => {
    expect(violates(meal('سالاد شیرازی', ['خیار', 'گوجه']), 'لاکتوز')).toBe(false);
    expect(violates(meal('چای شیرین', ['چای', 'قند']), 'لاکتوز')).toBe(false);
    expect(violates(meal('اسموتی', ['موز', 'کره بادام‌زمینی']), 'لاکتوز')).toBe(false);
    expect(violates(meal('اسموتی', ['موز', 'شیر کم‌چرب']), 'لاکتوز')).toBe(true);
    expect(violates(meal('نان و پنیر', ['پنیر کم‌چرب']), 'لاکتوز')).toBe(true);
  });

  it('chicken rule ignores eggs; egg rule catches omelets by title', () => {
    expect(violates(meal('املت', ['تخم‌مرغ']), 'مرغ')).toBe(false);
    expect(violates(meal('خوراک مرغ', ['سینه مرغ']), 'مرغ')).toBe(true);
    expect(violates(meal('املت قارچ', ['قارچ', 'روغن']), 'تخم‌مرغ')).toBe(true);
  });

  it('gluten rule catches bread, pasta and oats but not chicken (جوجه)', () => {
    expect(violates(meal('نان و پنیر', ['نان سنگک']), 'گلوتن')).toBe(true);
    expect(violates(meal('ماکارونی', ['ماکارونی']), 'گلوتن')).toBe(true);
    expect(violates(meal('فرنی', ['جو دوسر']), 'گلوتن')).toBe(true);
    expect(violates(meal('جوجه کباب', ['جوجه', 'برنج']), 'گلوتن')).toBe(false);
  });
});

describe('real sample with a fish allergy (data.txt, 2026-10-06)', () => {
  const profile = readJson('user_fish_allergy_profile.json').data;
  const plan = readJson('user_fish_allergy_plan.json').data;

  it('the previously generated plan is rejected only for the trout dinner on Friday (shrimp is allowed)', () => {
    expect(profile.allergiesNotes).toBe('ماهی');
    const result = validateDietPlanRestrictions({ plan, profile });
    expect(result.ok).toBe(false);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toContain('قزل');
    expect(result.issues[0]).not.toContain('میگو');
  });

  it('the same plan is rejected for both dishes when the user avoids all seafood', () => {
    const result = validateDietPlanRestrictions({ plan, profile: { ...profile, allergiesNotes: 'غذای دریایی' } });
    expect(result.issues).toHaveLength(2);
  });

  it('plan without the allergen passes', () => {
    const safe = clone(plan);
    safe.days[6].meals.dinner = { ...safe.days[6].meals.dinner, title: 'مرغ با برنج', ingredients: [{ name: 'سینه مرغ', amount: 150, unit: 'گرم' }] };
    expect(validateDietPlanRestrictions({ plan: safe, profile }).ok).toBe(true);
  });
});

describe('weekly skeleton honors restrictions', () => {
  const slots = ['breakfast', 'lunch', 'dinner'];
  it('never assigns fish to a user allergic to fish (200 seeds)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let a = seed;
      const rng = () => ((a = (a * 1664525 + 1013904223) % 4294967296) / 4294967296);
      const sk = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'غذای دریایی' }, enabledSlots: slots, rng });
      for (const d of sk.days) {
        expect(d.lunch.protein).not.toBe('fish');
        expect(d.dinner.protein).not.toBe('fish');
      }
    }
  });

  it('keeps a shrimp-only slot for a fish allergy and a fish-only slot for a shrimp allergy', () => {
    const rng = () => 0.5;
    const fishAllergy = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'ماهی' }, enabledSlots: slots, rng });
    const table = formatWeeklySkeletonForPrompt(fishAllergy);
    expect(table).toContain('میگو (بدون ماهی)');
    expect(table).not.toMatch(/ماهی یا میگو/);
    const fishDays = fishAllergy.days.filter((d) => d.lunch.protein === 'fish' || d.dinner.protein === 'fish').length;
    expect(fishDays).toBeLessThanOrEqual(2);

    const shrimpAllergy = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'میگو' }, enabledSlots: slots, rng });
    expect(formatWeeklySkeletonForPrompt(shrimpAllergy)).toContain('ماهی (بدون میگو و صدف‌داران)');
  });

  it('removes egg and gluten dependent options and survives combined restrictions', () => {
    const sk = buildWeeklyDietSkeleton({ profile: { allergiesNotes: 'تخم‌مرغ و گلوتن' }, enabledSlots: slots, rng: () => 0.5 });
    for (const d of sk.days) {
      expect(['egg']).not.toContain(d.lunch.protein);
      expect(['pasta', 'barley', 'bread']).not.toContain(d.lunch.carb);
      expect(['egg_dish', 'pancake', 'bread_cheese', 'porridge']).not.toContain(d.breakfast);
    }
    expect(() =>
      buildWeeklyDietSkeleton({
        profile: { allergiesNotes: 'ماهی مرغ گوشت قرمز حبوبات تخم‌مرغ', dietaryPreferences: ['vegan'] },
        enabledSlots: slots,
        rng: () => 0.3,
      })
    ).not.toThrow();
  });
});

describe('prompt states the restrictions as hard rules', () => {
  it('adds an explicit forbidden-ingredients line and marks the allergy as binding', () => {
    const { system, user } = new DietPlanPromptBuilder().build({ ...validDietProfile, allergiesNotes: 'ماهی' });
    expect(user).toContain('محدودیت‌های سخت و اجباری');
    expect(user).toContain('ماهی');
    expect(user).not.toContain('میگو و صدف‌داران');
    expect(system).toContain('رعایت آن کاملاً اجباری است');
    expect(formatRestrictionsForPrompt({})).toBeNull();
  });
});

describe('GenerateWeeklyDietPlanUseCase with allergies', () => {
  const profile = { ...validDietProfile, allergiesNotes: 'ماهی' };
  // The shared fixture contains fish dishes, so build a fish-free base plan first.
  const cleanPlan = () => {
    const p = clone(validWeeklyPlan);
    for (const day of p.days) {
      for (const m of Object.values(day.meals)) {
        if (/ماهی/.test(m.title) || m.ingredients.some((i) => /ماهی/.test(i.name))) {
          m.title = `${m.title} (مرغ)`.replace(/ماهی/g, 'مرغ');
          m.ingredients = m.ingredients.map((i) => ({ ...i, name: i.name.replace(/ماهی/g, 'مرغ') }));
        }
      }
    }
    return p;
  };
  const fishPlan = () => {
    const p = cleanPlan();
    p.days[0].meals.dinner.title = 'ماهی قزل‌آلا با برنج';
    p.days[0].meals.dinner.ingredients = [{ name: 'ماهی قزل‌آلا', amount: 150, unit: 'گرم' }];
    return p;
  };
  const make = () => {
    const dietProfileRepository = { findByUserId: jest.fn().mockResolvedValue(profile) };
    const dietPlanRepository = {
      archiveActiveByUserId: jest.fn().mockResolvedValue(1),
      create: jest.fn().mockResolvedValue({ id: 'plan-1', userId: 'u', status: 'active', dailyCalorieTarget: 2000, days: [], createdAt: new Date() }),
    };
    const dietPlanGenerator = { generate: jest.fn() };
    const promptBuilder = { build: jest.fn().mockReturnValue({ system: 's', user: 'u' }) };
    const rateLimitService = { assertFullGenerationAllowed: jest.fn(), checkAndTrackFullGeneration: jest.fn().mockResolvedValue(2) };
    const useCase = new GenerateWeeklyDietPlanUseCase(dietProfileRepository, dietPlanRepository, dietPlanGenerator, promptBuilder, rateLimitService);
    return { useCase, dietPlanGenerator, dietPlanRepository, rateLimitService };
  };

  it('retries with the violation list and stores the clean second plan', async () => {
    const { useCase, dietPlanGenerator, dietPlanRepository } = make();
    dietPlanGenerator.generate.mockResolvedValueOnce(fishPlan()).mockResolvedValueOnce(cleanPlan());

    await useCase.execute('u');

    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    expect(dietPlanGenerator.generate.mock.calls[1][0].user).toContain('محدودیت غذایی کاربر (ماهی)');
    const stored = dietPlanRepository.create.mock.calls[0][0].days;
    expect(JSON.stringify(stored)).not.toContain('قزل');
  });

  it('never stores a plan that still contains the allergen after the retry, and keeps the quota', async () => {
    const { useCase, dietPlanGenerator, dietPlanRepository, rateLimitService } = make();
    dietPlanGenerator.generate.mockResolvedValue(fishPlan());

    await expect(useCase.execute('u')).rejects.toThrow(ExternalServiceError);

    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    expect(dietPlanRepository.create).not.toHaveBeenCalled();
    expect(rateLimitService.checkAndTrackFullGeneration).not.toHaveBeenCalled();
  });
});

describe('SwapMealUseCase with allergies', () => {
  const profile = { ...validDietProfile, allergiesNotes: 'ماهی', userId: 'u' };
  const input = { calories: 800, proteinG: 50, carbsG: 90, fatG: 25, currentMealTitle: 'x', mealType: 'dinner', otherMealsOfDay: [] };
  const goodMeal = { title: 'مرغ و برنج', description: 'd', ingredients: [{ name: 'مرغ', amount: 150, unit: 'گرم' }], calories: 800, proteinG: 50, carbsG: 90, fatG: 25 };
  const fishMeal = { ...goodMeal, title: 'ماهی با برنج', ingredients: [{ name: 'ماهی قزل‌آلا', amount: 150, unit: 'گرم' }] };
  const make = (generate) => {
    const rateLimitService = { assertMealSwapAllowed: jest.fn(), checkAndTrackMealSwap: jest.fn().mockResolvedValue(4) };
    const useCase = new SwapMealUseCase(
      { findByUserId: jest.fn().mockResolvedValue(profile) },
      { generate },
      { build: jest.fn().mockReturnValue({ system: 's', user: 'u' }) },
      rateLimitService
    );
    return { useCase, rateLimitService };
  };

  it('retries when the swapped meal contains the allergen and returns the safe retry', async () => {
    const generate = jest.fn().mockResolvedValueOnce(clone(fishMeal)).mockResolvedValueOnce(clone(goodMeal));
    const { useCase } = make(generate);
    const result = await useCase.execute('u', input);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.meal.title).toBe('مرغ و برنج');
  });

  it('fails and keeps the swap quota when the retry still contains the allergen', async () => {
    const generate = jest.fn().mockResolvedValue(clone(fishMeal));
    const { useCase, rateLimitService } = make(generate);
    await expect(useCase.execute('u', input)).rejects.toThrow(/dietary restrictions/);
    expect(rateLimitService.checkAndTrackMealSwap).not.toHaveBeenCalled();
  });
});
