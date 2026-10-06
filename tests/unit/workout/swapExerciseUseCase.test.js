import { jest } from '@jest/globals';
import { SwapExerciseUseCase } from '../../../src/application/workout/SwapExerciseUseCase.js';
import { filterCatalog } from '../../../src/application/workout/exerciseFilter.js';
import prisma from '../../../src/infrastructure/database/prisma.js';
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

  const oldExercise = {
    key: 'db_bench_press',
    id: 'db_bench_press',
    primaryMuscle: 'chest',
    category: 'strength',
    disciplines: ['bodybuilding'],
    levels: ['beginner', 'intermediate'],
    locations: ['gym'],
    equipment: ['dumbbell', 'bench'],
    isActive: true,
  };

  const replacementExercise = {
    key: 'barbell_bench_press',
    id: 'barbell_bench_press',
    name: 'پرس سینه هالتر',
    primaryMuscle: 'chest',
    category: 'strength',
    pattern: 'horizontal_push',
    disciplines: ['bodybuilding'],
    levels: ['beginner', 'intermediate'],
    locations: ['gym'],
    equipment: ['barbell', 'bench'],
    isActive: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();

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

    // Mock prisma
    jest.spyOn(prisma.exercise, 'findUnique').mockResolvedValue(oldExercise);
    jest.spyOn(prisma.exercise, 'findMany').mockResolvedValue([replacementExercise, oldExercise]);

    useCase = new SwapExerciseUseCase(mockPlanRepo, mockProfileRepo, mockRateLimitService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('should swap exercise successfully and return new item with remaining swaps', async () => {
    const result = await useCase.execute('user_1', 'plan_1', {
      sessionId: 'session_1',
      itemId: 'item_1',
    });

    expect(result).toHaveProperty('item');
    expect(result.item.exerciseId).toBe('barbell_bench_press');
    expect(result.item.sets).toBe(3);
    expect(result.remaining_exercise_swaps).toBe(4);
    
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

  test('SwapExerciseUseCase cannot swap into a high-impact exercise for a caution profile', async () => {
    mockProfileRepo.findByUserId.mockResolvedValue({
      ...mockProfile,
      injuryAreas: ['knee'],
    });

    const highImpactCandidate = {
      key: 'jump_bench',
      id: 'jump_bench',
      name: 'جامپ پرس',
      primaryMuscle: 'chest',
      category: 'plyometric',
      pattern: 'horizontal_push',
      disciplines: ['bodybuilding'],
      levels: ['beginner', 'intermediate'],
      locations: ['gym'],
      equipment: ['bench'],
      isActive: true,
      contraindications: [],
    };

    jest.spyOn(prisma.exercise, 'findMany').mockResolvedValue([highImpactCandidate, oldExercise]);

    await expect(
      useCase.execute('user_1', 'plan_1', { sessionId: 'session_1', itemId: 'item_1' })
    ).rejects.toThrow(NoAlternativeExerciseError);
  });
});

