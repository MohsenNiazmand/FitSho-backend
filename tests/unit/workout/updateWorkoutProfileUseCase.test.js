import { jest } from '@jest/globals';
import { UpdateWorkoutProfileUseCase } from '../../../src/application/workout/WorkoutProfileUseCases.js';
import { NonPersianTextError, ValidationError } from '../../../src/domain/errors/AppError.js';

describe('UpdateWorkoutProfileUseCase Unit Tests', () => {
  let useCase;
  let mockWorkoutProfileRepo;
  let mockDietProfileRepo;
  let mockWorkoutPlanRepo;

  const validPayload = {
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'full_body' },
    primaryGoal: 'muscle_gain',
    level: 'beginner',
    daysPerWeek: 3,
    sessionMinutes: 60,
    location: 'gym',
    equipment: ['dumbbell', 'bench'],
    injuryAreas: [],
    medicalConditions: [],
    injuryNotes: null,
    painLevel: 0,
  };

  beforeEach(() => {
    mockWorkoutProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockImplementation((userId, data) =>
        Promise.resolve({ id: 'prof_1', userId, ...data, createdAt: new Date(), updatedAt: new Date() })
      ),
    };

    mockDietProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue({ id: 'diet_prof_1', userId: 'user_1' }),
    };

    mockWorkoutPlanRepo = {
      findActiveByUserId: jest.fn().mockResolvedValue(null),
    };

    useCase = new UpdateWorkoutProfileUseCase(
      mockWorkoutProfileRepo,
      mockDietProfileRepo,
      undefined,
      undefined,
      mockWorkoutPlanRepo
    );
  });

  test('should throw ValidationError if DietProfile does not exist', async () => {
    mockDietProfileRepo.findByUserId.mockResolvedValue(null);

    await expect(useCase.execute('user_1', validPayload)).rejects.toThrow(
      /Complete your diet profile first/
    );
  });

  test('should reject non-array equipment and injuryAreas values', async () => {
    await expect(
      useCase.execute('user_1', { ...validPayload, equipment: 'dumbbell' })
    ).rejects.toThrow(/Equipment must be an array/);

    await expect(
      useCase.execute('user_1', { ...validPayload, injuryAreas: 'shoulder' })
    ).rejects.toThrow(/Injury areas must be an array/);
  });

  test('should upsert valid profile and return formatted result', async () => {
    const result = await useCase.execute('user_1', validPayload);

    expect(result).toHaveProperty('id', 'prof_1');
    expect(result.disciplines).toEqual(['bodybuilding']);
    expect(result.primaryGoal).toBe('muscle_gain');
    expect(result.shouldRegeneratePlan).toBe(false);
  });

  test('should set shouldRegeneratePlan to true when plan-affecting fields change and active plan exists', async () => {
    const oldProfile = {
      id: 'prof_1',
      userId: 'user_1',
      ...validPayload,
      level: 'beginner',
    };

    mockWorkoutProfileRepo.findByUserId.mockResolvedValue(oldProfile);
    mockWorkoutPlanRepo.findActiveByUserId.mockResolvedValue({ id: 'plan_1', status: 'active' });

    const newPayload = {
      ...validPayload,
      level: 'intermediate',
    };

    const result = await useCase.execute('user_1', newPayload);

    expect(result.shouldRegeneratePlan).toBe(true);
  });

  test('should throw ValidationError for invalid disciplines count (>2 or <1)', async () => {
    await expect(useCase.execute('user_1', { ...validPayload, disciplines: [] })).rejects.toThrow(
      ValidationError
    );

    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        disciplines: ['bodybuilding', 'fitness', 'cardio'],
      })
    ).rejects.toThrow(ValidationError);
  });

  test('should throw ValidationError for non-unique disciplines', async () => {
    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        disciplines: ['bodybuilding', 'bodybuilding'],
      })
    ).rejects.toThrow(/Disciplines must be unique/);
  });

  test('should throw ValidationError if style does not belong to discipline', async () => {
    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        disciplines: ['bodybuilding'],
        styles: { bodybuilding: 'hiit' }, // hiit belongs to fitness
      })
    ).rejects.toThrow(ValidationError);
  });

  test('should throw ValidationError if primaryGoal is not compatible with selected disciplines', async () => {
    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        disciplines: ['cardio'],
        styles: { cardio: 'liss' },
        primaryGoal: 'muscle_gain', // muscle_gain requires bodybuilding or fitness
      })
    ).rejects.toThrow(/Primary goal is not compatible/);
  });

  test('should throw ValidationError if daysPerWeek is outside style allowed range for 1 discipline', async () => {
    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        disciplines: ['bodybuilding'],
        styles: { bodybuilding: 'full_body' }, // full_body requires 2-4 days
        daysPerWeek: 5,
      })
    ).rejects.toThrow(/requires between 2 and 4 days/);
  });

  test('should throw ValidationError if painLevel > 0 when no injuryAreas specified', async () => {
    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        injuryAreas: [],
        painLevel: 5,
      })
    ).rejects.toThrow(/Pain level must be 0 when no injury areas/);
  });

  test('should throw ValidationError if injuryNotes contains non-Persian characters', async () => {
    await expect(
      useCase.execute('user_1', {
        ...validPayload,
        injuryAreas: ['low_back_disc'],
        painLevel: 3,
        injuryNotes: 'back pain in English',
      })
    ).rejects.toThrow(NonPersianTextError);
  });
});
