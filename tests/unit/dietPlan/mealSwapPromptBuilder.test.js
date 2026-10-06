import { MealSwapPromptBuilder } from '../../../src/application/dietPlan/MealSwapPromptBuilder.js';
import { validDietProfile } from '../../fixtures/dietPlanFixtures.js';

describe('MealSwapPromptBuilder', () => {
  const promptBuilder = new MealSwapPromptBuilder();

  it('builds swap prompt with as-eaten weights, 4P+4C+9F formula, and chelo rice rules', () => {
    const prompt = promptBuilder.build({
      targetMacros: { calories: 450, proteinG: 35, carbsG: 45, fatG: 14 },
      profile: validDietProfile,
      currentMealTitle: 'زرشک‌پلو با مرغ',
      mealType: 'lunch',
      otherMealsOfDay: ['املت', 'سیب'],
    });

    // 1. Calories and macros
    expect(prompt.system).toContain('هدف کالری این وعده: دقیقاً 450 کیلوکالری.');
    expect(prompt.system).toContain('پروتئین 35g');
    expect(prompt.system).toContain('کربوهیدرات 45g');
    expect(prompt.system).toContain('چربی 14g');

    // 2. 4P + 4C + 9F
    expect(prompt.system).toContain('۴ × پروتئین + ۴ × کربوهیدرات + ۹ × چربی');

    // 3. As-eaten weight rule (no cooked/raw words in names)
    expect(prompt.system).toContain('وزن غذای آماده‌ی خوردن');
    expect(prompt.system).toContain('در title یا name نیاورید');

    // 4. Chelo dishes without brown rice
    expect(prompt.system).toContain('برنج قهوه‌ای');
    expect(prompt.system).toContain('برنج ایرانی سفید');

    // 5. Meal type label
    expect(prompt.system).toContain('ناهار');

    // 6. Current meal negative prompt
    expect(prompt.system).toContain('زرشک‌پلو با مرغ');

    // 7. Other meals of day
    expect(prompt.system).toContain('املت، سیب');

    // User prompt
    expect(prompt.user).toContain('450 کیلوکالری');
    expect(prompt.user).toContain('ناهار');
  });

  it('includes retry issue in user prompt when provided', () => {
    const prompt = promptBuilder.build({
      targetMacros: { calories: 400, proteinG: 30, carbsG: 40, fatG: 10 },
      profile: validDietProfile,
      currentMealTitle: 'کوفته',
      mealType: 'dinner',
      retryIssue: 'کالری بیش از ۱۰٪ فاصله دارد',
    });

    expect(prompt.user).toContain('اشکال در پیشنهاد قبلی که باید حتماً اصلاح شود');
    expect(prompt.user).toContain('کالری بیش از ۱۰٪ فاصله دارد');
  });

  it('handles empty otherMealsOfDay and missing currentMealTitle gracefully', () => {
    const prompt = promptBuilder.build({
      targetMacros: { calories: 300, proteinG: 20, carbsG: 30, fatG: 8 },
      profile: { ...validDietProfile, dietaryPreferences: [] },
    });

    expect(prompt.system).toBeDefined();
    expect(prompt.user).toBeDefined();
    expect(prompt.user).toContain('300 کیلوکالری');
  });
});
