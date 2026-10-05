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

  it('throws ExternalServiceError when both first and retry plans fail validation', async () => {
    const invalidPlan = {
      dailyCalorieTarget: 2000,
      days: validWeeklyPlan.days.map((day) => ({
        ...day,
        meals: {
          ...day.meals,
          dinner: { ...day.meals.dinner, calories: 10, proteinG: 1, carbsG: 1, fatG: 0 },
        },
      })),
    };

    const { useCase, dietPlanGenerator, dietPlanRepository } = makeGenerateUseCase();
    dietPlanGenerator.generate
      .mockResolvedValueOnce(invalidPlan)
      .mockResolvedValueOnce(invalidPlan);

    await expect(useCase.execute('user-1')).rejects.toThrow(ExternalServiceError);
    expect(dietPlanGenerator.generate).toHaveBeenCalledTimes(2);
    expect(dietPlanRepository.create).not.toHaveBeenCalled();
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
