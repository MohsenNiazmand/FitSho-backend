import { jest } from '@jest/globals';
import { ValidationError, NotFoundError, ExternalServiceError } from '../../../src/domain/errors/AppError.js';
import { DietPlanPromptBuilder } from '../../../src/application/dietPlan/DietPlanPromptBuilder.js';
import {
  GenerateWeeklyDietPlanUseCase,
  GetActiveDietPlanUseCase,
  ListDietPlansUseCase,
} from '../../../src/application/dietPlan/GenerateWeeklyDietPlanUseCase.js';
import { validDietProfile, validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

const savedPlan = {
  id: 'plan-1',
  userId: 'user-1',
  status: 'active',
  dailyCalorieTarget: 2000,
  days: validWeeklyPlan.days,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

function makeGenerateUseCase({ profile = validDietProfile, generatedPlan = validWeeklyPlan } = {}) {
  const dietProfileRepository = {
    findByUserId: jest.fn().mockResolvedValue(profile),
  };
  const dietPlanRepository = {
    archiveActiveByUserId: jest.fn().mockResolvedValue(1),
    create: jest.fn().mockResolvedValue(savedPlan),
  };
  const dietPlanGenerator = {
    generate: jest.fn().mockResolvedValue(generatedPlan),
  };
  const promptBuilder = {
    build: jest.fn().mockReturnValue({ system: 'sys', user: 'usr' }),
  };
  const rateLimitService = {
    assertFullGenerationAllowed: jest.fn(),
    checkAndTrackFullGeneration: jest.fn().mockResolvedValue(2),
  };

  const useCase = new GenerateWeeklyDietPlanUseCase(
    dietProfileRepository,
    dietPlanRepository,
    dietPlanGenerator,
    promptBuilder,
    rateLimitService
  );

  return { useCase, dietProfileRepository, dietPlanRepository, dietPlanGenerator, promptBuilder, rateLimitService };
}

describe('DietPlanPromptBuilder', () => {
  it('builds system and user prompts from diet profile', () => {
    const builder = new DietPlanPromptBuilder();
    const prompt = builder.build(validDietProfile);

    expect(prompt.system).toContain('JSON');
    expect(prompt.system).toContain('مشاوره پزشک');
    expect(prompt.user).toContain('سن: 30 سال');
    expect(prompt.user).toContain('هدف:');
  });
});

describe('GenerateWeeklyDietPlanUseCase', () => {
  it('generates and persists a weekly diet plan', async () => {
    const { useCase, dietPlanGenerator, dietPlanRepository, promptBuilder } = makeGenerateUseCase();

    const result = await useCase.execute('user-1');

    expect(promptBuilder.build).toHaveBeenCalledWith(validDietProfile);
    expect(dietPlanGenerator.generate).toHaveBeenCalledWith({ system: 'sys', user: 'usr' });
    expect(dietPlanRepository.archiveActiveByUserId).toHaveBeenCalledWith('user-1');
    // Stored calories are derived from macros (4P + 4C + 9F); everything else is unchanged.
    const expectedDays = structuredClone(validWeeklyPlan.days);
    for (const day of expectedDays) {
      for (const meal of Object.values(day.meals)) {
        meal.calories = Math.round(4 * meal.proteinG + 4 * meal.carbsG + 9 * meal.fatG);
      }
    }
    expect(dietPlanRepository.create).toHaveBeenCalledWith({
      userId: 'user-1',
      status: 'active',
      dailyCalorieTarget: 2000,
      days: expectedDays,
    });
    expect(result.id).toBe('plan-1');
    expect(result.dailyCalorieTarget).toBe(2000);
  });

  it('throws ValidationError when diet profile is missing', async () => {
    const { useCase } = makeGenerateUseCase({ profile: null });

    await expect(useCase.execute('user-1')).rejects.toThrow(ValidationError);
  });

  it('retries once when first generated plan is invalid and saves if second is valid', async () => {
    const invalidPlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day, idx) => {
        if (idx === 0) {
          return {
            ...day,
            meals: {
              ...day.meals,
              dinner: { ...day.meals.dinner, calories: 10, proteinG: 1, carbsG: 1, fatG: 0 },
            },
          };
        }
        return day;
      }),
    };

    const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
    dietPlanGenerator.generate
      .mockResolvedValueOnce(invalidPlan)
      .mockResolvedValueOnce(validWeeklyPlan);

    const result = await useCase.execute('user-1');

    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    const retryCallArg = dietPlanGenerator.generate.mock.calls[1][0];
    expect(retryCallArg.user).toContain('نکات اصلاحی برای رفع مشکلات تلاش قبلی');
    expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
    expect(result.id).toBe('plan-1');
  });

  it('saves plan via scaling fallback when second attempt has an off-target day within scaling limits', async () => {
    // -18% off target (factor 1.22 is within 0.75-1.3)
    const slightlyOffPlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day) => {
        const meals = {};
        for (const slot of Object.keys(day.meals)) {
          meals[slot] = {
            ...day.meals[slot],
            proteinG: 21,
            carbsG: 43,
            fatG: 8,
            calories: 328, // 5 * 328 = 1640 kcal (-18%)
          };
        }
        return { ...day, meals };
      }),
    };

    const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
    dietPlanGenerator.generate
      .mockResolvedValueOnce(slightlyOffPlan)
      .mockResolvedValueOnce(slightlyOffPlan);

    const result = await useCase.execute('user-1');

    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
    expect(result.id).toBe('plan-1');
  });

  it('triggers retry on soft variety issues, but accepts plan after retry if soft issue persists (never throws 502)', async () => {
    // Plan with soft issue: duplicate titles across Saturday and Sunday
    const softIssuePlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day, idx) => {
        if (idx === 0 || idx === 1) {
          return {
            ...day,
            meals: {
              ...day.meals,
              lunch: { ...day.meals.lunch, title: 'خوراک مرغ تکراری' },
            },
          };
        }
        return day;
      }),
    };

    const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
    dietPlanGenerator.generate
      .mockResolvedValueOnce(softIssuePlan)
      .mockResolvedValueOnce(softIssuePlan);

    const result = await useCase.execute('user-1');

    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    const retryCallArg = dietPlanGenerator.generate.mock.calls[1][0];
    expect(retryCallArg.user).toContain('تکرار نام غذا در طول هفته');
    expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
    expect(result.id).toBe('plan-1');
  });

  it('throws ExternalServiceError when both first and retry plans fail validation and cannot be scaled', async () => {
    // 5 meals * 100 kcal = 500 kcal (factor 4.0 > 1.3, scaling rejected)
    const severelyInvalidPlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day) => {
        const meals = {};
        for (const slot of Object.keys(day.meals)) {
          meals[slot] = {
            ...day.meals[slot],
            proteinG: 5,
            carbsG: 10,
            fatG: 2,
            calories: 100,
          };
        }
        return { ...day, meals };
      }),
    };

    const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
    dietPlanGenerator.generate
      .mockResolvedValueOnce(severelyInvalidPlan)
      .mockResolvedValueOnce(severelyInvalidPlan);

    await expect(useCase.execute('user-1')).rejects.toThrow(ExternalServiceError);
    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    expect(dietPlanRepository.create).not.toHaveBeenCalled();
  });


  describe('retry safety', () => {
    const softIssuePlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day, idx) =>
        idx < 2
          ? { ...day, meals: { ...day.meals, lunch: { ...day.meals.lunch, title: 'خوراک مرغ تکراری' } } }
          : day
      ),
    };

    const hardInvalidPlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day) => {
        const meals = {};
        for (const slot of Object.keys(day.meals)) {
          meals[slot] = { ...day.meals[slot], proteinG: 5, carbsG: 10, fatG: 2, calories: 100 };
        }
        return { ...day, meals };
      }),
    };

    it('does not call the AI again for soft issues other than duplicate titles', async () => {
      const heavyFatPlan = {
        dailyCalorieTarget: 2000,
        days: validWeeklyPlan.days.map((day) => {
          const meals = {};
          for (const slot of Object.keys(day.meals)) {
            const m = day.meals[slot];
            // same calories, shifted from carbs to fat (hard checks still pass)
            const calories = 4 * m.proteinG + 4 * m.carbsG + 9 * m.fatG;
            const fatG = Math.round((calories * 0.5) / 9);
            const carbsG = Math.max(0, Math.round((calories - 4 * m.proteinG - 9 * fatG) / 4));
            meals[slot] = { ...m, fatG, carbsG, calories: 4 * m.proteinG + 4 * carbsG + 9 * fatG };
          }
          return { ...day, meals };
        }),
      };
      const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
      dietPlanGenerator.generate.mockResolvedValue(heavyFatPlan);

      await useCase.execute('user-1');

      expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(1);
      expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
    });

    it('keeps the first plan when the retry request itself fails', async () => {
      const { useCase, dietPlanGenerator, dietPlanRepository, rateLimitService } = makeGenerateUseCase();
      dietPlanGenerator.generate
        .mockResolvedValueOnce(softIssuePlan)
        .mockRejectedValueOnce(new ExternalServiceError('Failed to reach AI API'));

      const result = await useCase.execute('user-1');

      expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
      expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
      expect(rateLimitService.checkAndTrackFullGeneration).toHaveBeenCalledTimes(1);
      expect(result.id).toBe('plan-1');
    });

    it('keeps the first plan when the retry is hard-invalid and cannot be scaled', async () => {
      const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
      dietPlanGenerator.generate
        .mockResolvedValueOnce(softIssuePlan)
        .mockResolvedValueOnce(hardInvalidPlan);

      await useCase.execute('user-1');

      const storedDays = dietPlanRepository.create.mock.calls[0][0].days;
      expect(storedDays[0].meals.lunch.title).toBe('خوراک مرغ تکراری');
      expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
    });

    it('rethrows the retry error when the first plan was hard-invalid too', async () => {
      const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
      dietPlanGenerator.generate
        .mockResolvedValueOnce(hardInvalidPlan)
        .mockRejectedValueOnce(new ExternalServiceError('Failed to reach AI API'));

      await expect(useCase.execute('user-1')).rejects.toThrow('Failed to reach AI API');
      expect(dietPlanRepository.create).not.toHaveBeenCalled();
    });

    it('never fails the request because of protein-range deviations alone', async () => {
      const lowProteinPlan = {
        dailyCalorieTarget: 2000,
        days: validWeeklyPlan.days.map((day) => {
          const meals = {};
          for (const slot of Object.keys(day.meals)) {
            const m = day.meals[slot];
            // same calories, protein replaced by carbs (4 kcal/g both)
            meals[slot] = { ...m, carbsG: m.carbsG + m.proteinG - 5, proteinG: 5 };
          }
          return { ...day, meals };
        }),
      };
      const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
      dietPlanGenerator.generate.mockResolvedValue(lowProteinPlan);

      await useCase.execute('user-1');

      expect(dietPlanGenerator.generate.mock.calls.length).toBeLessThanOrEqual(2);
      expect(dietPlanRepository.create).toHaveBeenCalledTimes(1);
    });

    it('stores meal calories derived from macros instead of the AI-stated numbers', async () => {
      const inflatedPlan = {
        dailyCalorieTarget: 2000,
        days: validWeeklyPlan.days.map((day) => ({
          ...day,
          meals: { ...day.meals, dinner: { ...day.meals.dinner, calories: day.meals.dinner.calories + 1 } },
        })),
      };
      const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
      dietPlanGenerator.generate.mockResolvedValue(inflatedPlan);

      await useCase.execute('user-1');

      const dinner = dietPlanRepository.create.mock.calls[0][0].days[0].meals.dinner;
      expect(dinner.calories).toBe(
        Math.round(4 * dinner.proteinG + 4 * dinner.carbsG + 9 * dinner.fatG)
      );
    });

    it('does not mutate the plan object returned by the generator', async () => {
      const { useCase, dietPlanGenerator } = makeGenerateUseCase();
      const original = structuredClone(softIssuePlan);
      dietPlanGenerator.generate.mockResolvedValue(softIssuePlan);

      await useCase.execute('user-1');

      expect(softIssuePlan).toEqual(original);
    });
  });

  it('does not consume quota when the AI fails', async () => {
    const { useCase, dietPlanGenerator, rateLimitService } = makeGenerateUseCase();
    dietPlanGenerator.generate.mockRejectedValue(new Error('AI failure'));

    await expect(useCase.execute('user-1')).rejects.toThrow('AI failure');
    expect(rateLimitService.assertFullGenerationAllowed).toHaveBeenCalledTimes(1);
    expect(rateLimitService.checkAndTrackFullGeneration).not.toHaveBeenCalled();
  });

  it('does not call the AI when full generation quota is already exhausted', async () => {
    const { useCase, dietPlanGenerator, rateLimitService } = makeGenerateUseCase();
    rateLimitService.assertFullGenerationAllowed.mockImplementation(() => {
      throw new Error('Quota reached');
    });

    await expect(useCase.execute('user-1')).rejects.toThrow('Quota reached');
    expect(dietPlanGenerator.generate).not.toHaveBeenCalled();
    expect(rateLimitService.checkAndTrackFullGeneration).not.toHaveBeenCalled();
  });

  it('does not consume quota if saving the plan in repository fails after AI succeeded', async () => {
    const { useCase, dietPlanRepository, rateLimitService } = makeGenerateUseCase();
    dietPlanRepository.create.mockRejectedValue(new Error('DB failure'));

    await expect(useCase.execute('user-1')).rejects.toThrow('DB failure');
    expect(rateLimitService.checkAndTrackFullGeneration).not.toHaveBeenCalled();
  });
});

describe('GetActiveDietPlanUseCase', () => {
  it('returns active plan when found', async () => {
    const dietPlanRepository = {
      findActiveByUserId: jest.fn().mockResolvedValue(savedPlan),
    };
    const useCase = new GetActiveDietPlanUseCase(dietPlanRepository);

    const result = await useCase.execute('user-1');

    expect(result.id).toBe('plan-1');
  });

  it('throws NotFoundError when no active plan', async () => {
    const dietPlanRepository = {
      findActiveByUserId: jest.fn().mockResolvedValue(null),
    };
    const useCase = new GetActiveDietPlanUseCase(dietPlanRepository);

    await expect(useCase.execute('user-1')).rejects.toThrow(NotFoundError);
  });
});

describe('ListDietPlansUseCase', () => {
  it('returns paginated diet plan history', async () => {
    const dietPlanRepository = {
      listByUserId: jest.fn().mockResolvedValue({ items: [savedPlan], total: 1 }),
    };
    const useCase = new ListDietPlansUseCase(dietPlanRepository);

    const result = await useCase.execute('user-1', {});

    expect(result.items).toHaveLength(1);
    expect(result.pagination.total).toBe(1);
  });
});
