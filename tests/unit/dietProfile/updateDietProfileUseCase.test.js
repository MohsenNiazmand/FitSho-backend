import { jest } from '@jest/globals';
import { ValidationError, NotFoundError } from '../../../src/domain/errors/AppError.js';
import {
  GetDietProfileUseCase,
  UpdateDietProfileUseCase,
} from '../../../src/application/dietProfile/UpdateDietProfileUseCase.js';
import { DietProfileOptionsService } from '../../../src/application/dietProfile/DietProfileOptionsService.js';
import { DEFAULT_MEAL_SLOTS } from '../../../src/application/dietProfile/dietProfileOptionsConfig.js';

const validInput = {
  age: 30,
  heightCm: 175,
  weightKg: 75,
  gender: 'male',
  job: 'مهندس',
  goal: 'weight_loss',
  goalNotes: 'کاهش تدریجی',
  activityLevel: 'moderate',
  doesExercise: true,
  exerciseType: 'دویدن',
  exerciseDaysPerWeek: 3,
  dietaryPreferences: ['halal'],
  allergiesNotes: 'حساسیت به بادام',
};

const savedProfile = {
  id: 'profile-1',
  userId: 'user-1',
  ...validInput,
  mealSlots: DEFAULT_MEAL_SLOTS,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

function makeUpdateUseCase({
  upsertResult = savedProfile,
  existingProfile = null,
  user = null,
  usageQuota = null,
} = {}) {
  const dietProfileRepository = {
    findByUserId: jest.fn().mockResolvedValue(existingProfile),
    upsert: jest.fn().mockResolvedValue(upsertResult),
  };

  const userRepository = {
    findById: jest.fn().mockResolvedValue(user ?? { id: 'user-1', mobile: '09121234567' }),
  };

  const usageQuotaRepository = {
    findByMobile: jest.fn().mockResolvedValue(usageQuota),
    upsertQuota: jest.fn().mockResolvedValue({}),
  };

  const useCase = new UpdateDietProfileUseCase(
    dietProfileRepository,
    new DietProfileOptionsService(),
    undefined,
    userRepository,
    usageQuotaRepository
  );

  return { useCase, dietProfileRepository, userRepository, usageQuotaRepository };
}

function makeGetUseCase({ findResult = savedProfile } = {}) {
  const dietProfileRepository = {
    findByUserId: jest.fn().mockResolvedValue(findResult),
  };

  const useCase = new GetDietProfileUseCase(dietProfileRepository);

  return { useCase, dietProfileRepository };
}

describe('UpdateDietProfileUseCase', () => {
  it('upserts a valid diet profile and returns formatted data', async () => {
    const { useCase, dietProfileRepository } = makeUpdateUseCase();

    const result = await useCase.execute('user-1', validInput);

    expect(dietProfileRepository.upsert).toHaveBeenCalledWith('user-1', {
      age: 30,
      heightCm: 175,
      weightKg: 75,
      gender: 'male',
      job: 'مهندس',
      goal: 'weight_loss',
      goalNotes: 'کاهش تدریجی',
      activityLevel: 'moderate',
      doesExercise: true,
      exerciseType: 'دویدن',
      exerciseDaysPerWeek: 3,
      dietaryPreferences: ['halal'],
      allergiesNotes: 'حساسیت به بادام',
      bmi: 24.5,
      dailyCalorieTarget: 2133,
    });
    expect(result.id).toBe('profile-1');
    expect(result.goal).toBe('weight_loss');
    expect(result.mealSlots).toEqual(DEFAULT_MEAL_SLOTS);
  });

  it('clears exercise fields when doesExercise is false', async () => {
    const { useCase, dietProfileRepository } = makeUpdateUseCase();
    const input = {
      ...validInput,
      doesExercise: false,
      exerciseType: undefined,
      exerciseDaysPerWeek: undefined,
    };

    await useCase.execute('user-1', input);

    expect(dietProfileRepository.upsert).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        doesExercise: false,
        exerciseType: null,
        exerciseDaysPerWeek: null,
      })
    );
  });

  it.each([
    [{ ...validInput, age: 5 }, 'age'],
    [{ ...validInput, heightCm: 50 }, 'heightCm'],
    [{ ...validInput, weightKg: 10 }, 'weightKg'],
    [{ ...validInput, gender: 'other' }, 'gender'],
    [{ ...validInput, goal: 'unknown' }, 'goal'],
    [{ ...validInput, activityLevel: 'unknown' }, 'activityLevel'],
    [{ ...validInput, dietaryPreferences: ['atlantis'] }, 'dietary preference'],
  ])('throws ValidationError for invalid input: %p', async (input) => {
    const { useCase } = makeUpdateUseCase();

    await expect(useCase.execute('user-1', input)).rejects.toThrow(ValidationError);
  });

  it('requires exerciseType when doesExercise is true', async () => {
    const { useCase } = makeUpdateUseCase();

    await expect(
      useCase.execute('user-1', { ...validInput, exerciseType: '' })
    ).rejects.toThrow(ValidationError);
  });

  it('restores existing usage quota overrides when creating a profile for the first time', async () => {
    const genDate = new Date('2026-09-01T10:00:00Z');
    const swapDate = new Date('2026-09-01T12:00:00Z');
    const existingQuota = {
      mobile: '09121234567',
      fullDietGenerationsCount: 2,
      lastFullDietGenerationAt: genDate,
      dailyMealSwapsCount: 3,
      lastMealSwapAt: swapDate,
    };

    const { useCase, dietProfileRepository } = makeUpdateUseCase({
      existingProfile: null,
      usageQuota: existingQuota,
    });

    await useCase.execute('user-1', validInput, {
      user: { id: 'user-1', mobileNumber: '09121234567' },
    });

    expect(dietProfileRepository.upsert).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        fullDietGenerationsCount: 2,
        lastFullDietGenerationAt: genDate,
        dailyMealSwapsCount: 3,
        lastMealSwapAt: swapDate,
      })
    );
  });
});

describe('GetDietProfileUseCase', () => {
  it('returns the diet profile when it exists', async () => {
    const { useCase, dietProfileRepository } = makeGetUseCase();

    const result = await useCase.execute('user-1');

    expect(dietProfileRepository.findByUserId).toHaveBeenCalledWith('user-1');
    expect(result.goal).toBe('weight_loss');
  });

  it('throws NotFoundError when profile does not exist', async () => {
    const { useCase } = makeGetUseCase({ findResult: null });

    await expect(useCase.execute('user-1')).rejects.toThrow(NotFoundError);
  });
});
