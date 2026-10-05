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
    expect(dietPlanRepository.create).toHaveBeenCalledWith({
      userId: 'user-1',
      status: 'active',
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days,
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
