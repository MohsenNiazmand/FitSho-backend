import { jest } from '@jest/globals';
import { ValidationError, RateLimitExceededError } from '../../../src/domain/errors/AppError.js';
import { SwapMealUseCase } from '../../../src/application/dietPlan/SwapMealUseCase.js';
import { validDietProfile } from '../../fixtures/dietPlanFixtures.js';

describe('SwapMealUseCase', () => {
  function makeSwapUseCase({ profile = validDietProfile } = {}) {
    const dietProfileRepository = {
      findByUserId: jest.fn().mockResolvedValue(profile),
      incrementMealSwaps: jest.fn().mockResolvedValue(1),
      resetMealSwaps: jest.fn().mockResolvedValue(1),
    };
    const mealGenerator = {
      generate: jest.fn().mockResolvedValue({
        title: 'وعده جایگزین',
        description: 'توضیحات',
        ingredients: [{ name: 'مرغ پخته', amount: 150, unit: 'گرم' }],
        calories: 400,
        proteinG: 30,
        carbsG: 40,
        fatG: 10,
      }),
    };
    const promptBuilder = {
      build: jest.fn().mockReturnValue({ system: 'sys', user: 'usr' }),
    };
    const rateLimitService = {
      assertMealSwapAllowed: jest.fn(),
      checkAndTrackMealSwap: jest.fn().mockResolvedValue(4),
    };

    const useCase = new SwapMealUseCase(
      dietProfileRepository,
      mealGenerator,
      promptBuilder,
      rateLimitService
    );

    return { useCase, dietProfileRepository, mealGenerator, promptBuilder, rateLimitService };
  }

  it('swaps meal and tracks quota only after generation succeeds', async () => {
    const { useCase, mealGenerator, rateLimitService } = makeSwapUseCase();

    const result = await useCase.execute('user-1', {
      calories: 400,
      proteinG: 30,
      carbsG: 40,
      fatG: 10,
      currentMealTitle: 'ناهار قدیمی',
      mealType: 'lunch',
    });

    expect(rateLimitService.assertMealSwapAllowed).toHaveBeenCalledTimes(1);
    expect(mealGenerator.generate).toHaveBeenCalledTimes(1);
    expect(rateLimitService.checkAndTrackMealSwap).toHaveBeenCalledTimes(1);
    expect(result.remaining_meal_swaps).toBe(4);
    expect(result.meal.title).toBe('وعده جایگزین');
  });

  it('does not track quota when AI fails', async () => {
    const { useCase, mealGenerator, rateLimitService } = makeSwapUseCase();
    mealGenerator.generate.mockRejectedValue(new Error('AI failed'));

    await expect(
      useCase.execute('user-1', {
        calories: 400,
        proteinG: 30,
        carbsG: 40,
        fatG: 10,
      })
    ).rejects.toThrow('AI failed');

    expect(rateLimitService.assertMealSwapAllowed).toHaveBeenCalledTimes(1);
    expect(rateLimitService.checkAndTrackMealSwap).not.toHaveBeenCalled();
  });

  it('does not call AI when swap quota is already exhausted', async () => {
    const { useCase, mealGenerator, rateLimitService } = makeSwapUseCase();
    rateLimitService.assertMealSwapAllowed.mockImplementation(() => {
      throw new RateLimitExceededError('سقف ۵ بار در روز پر شده است');
    });

    await expect(
      useCase.execute('user-1', {
        calories: 400,
        proteinG: 30,
        carbsG: 40,
        fatG: 10,
      })
    ).rejects.toThrow(RateLimitExceededError);

    expect(mealGenerator.generate).not.toHaveBeenCalled();
    expect(rateLimitService.checkAndTrackMealSwap).not.toHaveBeenCalled();
  });

  it('throws ValidationError when profile is missing', async () => {
    const { useCase } = makeSwapUseCase({ profile: null });

    await expect(
      useCase.execute('user-1', {
        calories: 400,
        proteinG: 30,
        carbsG: 40,
        fatG: 10,
      })
    ).rejects.toThrow(ValidationError);
  });

  it('recomputes meal calories from macros if AI stated calories are inconsistent', async () => {
    const { useCase, mealGenerator } = makeSwapUseCase();
    // Stated calories = 500, but 30*4 + 40*4 + 10*9 = 370
    // Target = 390 (370 is within 10% of 390: [351..429])
    mealGenerator.generate.mockResolvedValueOnce({
      title: 'وعده با کالری اعلامی غلط',
      description: 'توضیحات',
      ingredients: [{ name: 'مرغ پخته', amount: 150, unit: 'گرم' }],
      calories: 500,
      proteinG: 30,
      carbsG: 40,
      fatG: 10,
    });

    const result = await useCase.execute('user-1', {
      calories: 390,
      proteinG: 30,
      carbsG: 40,
      fatG: 10,
    });

    expect(result.meal.calories).toBe(370);
  });

  it('triggers one retry when swapped meal is out-of-range (>10%) and succeeds if retry is valid', async () => {
    const { useCase, mealGenerator, promptBuilder, rateLimitService } = makeSwapUseCase();

    // First attempt: derived calories = 10*4 + 20*4 + 5*9 = 165 (outside 400 ±10%: 360..440)
    mealGenerator.generate.mockResolvedValueOnce({
      title: 'وعده خیلی کم‌کالری',
      ingredients: [{ name: 'خیار', amount: 100, unit: 'گرم' }],
      calories: 165,
      proteinG: 10,
      carbsG: 20,
      fatG: 5,
    });

    // Retry attempt: derived calories = 30*4 + 40*4 + 11*9 = 379 (within 400 ±10%)
    mealGenerator.generate.mockResolvedValueOnce({
      title: 'وعده مناسب در بار دوم',
      ingredients: [{ name: 'خوراک مرغ پخته', amount: 150, unit: 'گرم' }],
      calories: 379,
      proteinG: 30,
      carbsG: 40,
      fatG: 11,
    });

    const result = await useCase.execute('user-1', {
      calories: 400,
      proteinG: 30,
      carbsG: 40,
      fatG: 10,
    });

    expect(mealGenerator.generate).toHaveBeenCalledTimes(2);
    expect(promptBuilder.build).toHaveBeenCalledTimes(2);
    expect(promptBuilder.build).toHaveBeenLastCalledWith(
      expect.objectContaining({
        retryIssue: expect.stringContaining('کالری محاسبه‌شده برای وعده قبلی'),
      })
    );
    expect(result.meal.title).toBe('وعده مناسب در بار دوم');
    expect(result.meal.calories).toBe(379);
    expect(rateLimitService.checkAndTrackMealSwap).toHaveBeenCalledTimes(1);
  });

  it('throws ExternalServiceError and does not consume quota if retry is still out-of-range', async () => {
    const { useCase, mealGenerator, rateLimitService } = makeSwapUseCase();

    mealGenerator.generate.mockResolvedValue({
      title: 'وعده ناقص مداوم',
      ingredients: [{ name: 'خیار', amount: 100, unit: 'گرم' }],
      calories: 100,
      proteinG: 5,
      carbsG: 10,
      fatG: 2, // 5*4 + 10*4 + 2*9 = 78
    });

    await expect(
      useCase.execute('user-1', {
        calories: 400,
        proteinG: 30,
        carbsG: 40,
        fatG: 10,
      })
    ).rejects.toThrow('differ by more than 10% from target');

    expect(mealGenerator.generate).toHaveBeenCalledTimes(2);
    expect(rateLimitService.checkAndTrackMealSwap).not.toHaveBeenCalled();
  });

  it('ensures day total stays within ±5% when a meal is swapped within ±10%', async () => {
    const { useCase, mealGenerator } = makeSwapUseCase();

    // Replaced meal was 500 kcal out of a 2000 kcal day (25% of day).
    // Swapped meal is 460 kcal (within 500 ±10%: 450..550).
    // New day total: 2000 - 500 + 460 = 1960 kcal (-2% of 2000, well within ±5%).
    mealGenerator.generate.mockResolvedValueOnce({
      title: 'وعده جایگزین ۵۰۰ کالری',
      ingredients: [{ name: 'مرغ پخته', amount: 150, unit: 'گرم' }],
      calories: 460,
      proteinG: 40,
      carbsG: 40,
      fatG: 15.5, // 40*4 + 40*4 + 15.5*9 = 160 + 160 + 139.5 = 460
    });

    const result = await useCase.execute('user-1', {
      calories: 500,
      proteinG: 40,
      carbsG: 40,
      fatG: 15.5,
    });

    const originalDayCalories = 2000;
    const replacedMealCalories = 500;
    const newDayTotal = originalDayCalories - replacedMealCalories + result.meal.calories;
    const deviation = Math.abs(newDayTotal - originalDayCalories) / originalDayCalories;

    expect(deviation).toBeLessThanOrEqual(0.05);
  });
});
