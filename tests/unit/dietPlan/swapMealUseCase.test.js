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
});
