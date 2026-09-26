import { jest } from '@jest/globals';
import { SwapExerciseUseCase } from '../../../src/application/workout/SwapExerciseUseCase.js';
import { EXERCISE_CATALOG } from '../../../src/application/workout/exerciseCatalog.js';
import {
  NoAlternativeExerciseError,
  NotFoundError,
  RateLimitExceededError,
  ValidationError,
} from '../../../src/domain/errors/AppError.js';

describe('SwapExerciseUseCase Unit Tests', () => {
  let useCase;
  let mockPlanRepo;
  let mockProfileRepo;
  let mockRateLimitService;

  const mockProfile = {
    id: 'prof_1',
    userId: 'user_1',
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'full_body' },
    primaryGoal: 'muscle_gain',
    level: 'beginner',
    location: 'gym',
    equipment: ['dumbbell', 'bench'],
    injuryAreas: [],
    medicalConditions: [],
  };

  const mockPlan = {
    id: 'plan_1',
    userId: 'user_1',
    status: 'active',
    sessions: [
      {
        sessionId: 'session_1',
        sessionNumber: 1,
        warmup: [],
        main: [
          {
            itemId: 'item_1',
            exerciseId: 'db_bench_press',
            name: 'پرس سینه دمبل',
            sets: 3,
            reps: '8-10',
            durationSec: null,
            restSec: 90,
            rpe: 8,
            notes: 'نکته اجرا',
          },
        ],
        cooldown: [],
      },
    ],
  };

  beforeEach(() => {
    mockPlanRepo = {
      findActiveByUserId: jest.fn().mockResolvedValue(mockPlan),
      updateSessions: jest.fn().mockResolvedValue(mockPlan),
      updateDays: jest.fn().mockResolvedValue(mockPlan),
    };

    mockProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue(mockProfile),
    };

    mockRateLimitService = {
      assertExerciseSwapAllowed: jest.fn(),
      checkAndTrackExerciseSwap: jest.fn().mockResolvedValue(4),
      calculateCurrentLimits: jest.fn().mockReturnValue({ remaining_exercise_swaps: 4 }),
    };

    useCase = new SwapExerciseUseCase(mockPlanRepo, mockProfileRepo, mockRateLimitService);
  });

  test('should swap exercise successfully and return new item with remaining swaps', async () => {
    const result = await useCase.execute('user_1', 'plan_1', {
      sessionId: 'session_1',
      itemId: 'item_1',
    });

    expect(result).toHaveProperty('item');
    expect(result.item.exerciseId).not.toBe('db_bench_press');
    expect(result.item.sets).toBe(3);
    expect(result.remaining_exercise_swaps).toBe(4);
    const oldExercise = EXERCISE_CATALOG.find((exercise) => exercise.id === 'db_bench_press');
    const replacement = EXERCISE_CATALOG.find((exercise) => exercise.id === result.item.exerciseId);
    expect(replacement.primaryMuscle).toBe(oldExercise.primaryMuscle);
    expect(replacement.category).toBe(oldExercise.category);
    expect(mockPlanRepo.updateSessions).toHaveBeenCalled();
  });

  test('should throw ValidationError if sessionId or itemId is missing', async () => {
    await expect(
      useCase.execute('user_1', 'plan_1', { sessionId: '', itemId: 'item_1' })
    ).rejects.toThrow(ValidationError);

    await expect(
      useCase.execute('user_1', 'plan_1', { sessionId: 'session_1', itemId: '' })
    ).rejects.toThrow(ValidationError);
  });

  test('should throw NotFoundError if active plan or itemId is not found', async () => {
    mockPlanRepo.findActiveByUserId.mockResolvedValue(null);

    await expect(
      useCase.execute('user_1', 'plan_1', { sessionId: 'session_1', itemId: 'item_1' })
    ).rejects.toThrow(NotFoundError);
  });

  test('should throw RateLimitExceededError when swap quota is exceeded', async () => {
    mockRateLimitService.assertExerciseSwapAllowed.mockImplementation(() => {
      throw new RateLimitExceededError('Swap limit reached');
    });

    await expect(
      useCase.execute('user_1', 'plan_1', { sessionId: 'session_1', itemId: 'item_1' })
    ).rejects.toThrow(RateLimitExceededError);
    expect(mockPlanRepo.updateSessions).not.toHaveBeenCalled();
  });

  test('should not consume swap quota when an item is not found', async () => {
    await expect(
      useCase.execute('user_1', 'plan_1', { sessionId: 'session_1', itemId: 'missing' })
    ).rejects.toThrow(NotFoundError);
    expect(mockRateLimitService.checkAndTrackExerciseSwap).not.toHaveBeenCalled();
  });
});
