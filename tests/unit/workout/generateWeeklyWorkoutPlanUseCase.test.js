import { jest } from '@jest/globals';
import { GenerateWeeklyWorkoutPlanUseCase } from '../../../src/application/workout/GenerateWeeklyWorkoutPlanUseCase.js';
import {
  MedicalReferralRequiredError,
  ValidationError,
} from '../../../src/domain/errors/AppError.js';

describe('GenerateWeeklyWorkoutPlanUseCase Unit Tests', () => {
  let useCase;
  let mockWorkoutPlanRepo;
  let mockWorkoutProfileRepo;
  let mockDietProfileRepo;
  let mockAiClient;
  let mockRateLimitService;

  const mockDietProfile = { id: 'diet_1', userId: 'user_1', age: 28, weightKg: 75, heightCm: 175 };
  const mockWorkoutProfile = {
    id: 'prof_1',
    userId: 'user_1',
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'full_body' },
    goal: 'muscle_gain',
    level: 'beginner',
    daysPerWeek: 3,
    sessionMinutes: 60,
    location: 'gym',
    equipment: ['dumbbell', 'bench'],
    injuries: [],
    painLevel: 0,
    fullWorkoutGenerationsCount: 0,
  };

  const validRawAiPlan = {
    summary: 'برنامه تمرینی هوشمند',
    notes: { progression: 'افزایش تدریجی وزنه', safety: ['گرم کردن قبل از شروع'] },
    days: [
      {
        day: 'saturday',
        isRest: false,
        title: 'جلسه ۱',
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench_press', sets: 3, reps: '8-10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '12', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      { day: 'sunday', isRest: true },
      {
        day: 'monday',
        isRest: false,
        title: 'جلسه ۲',
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'lat_pulldown', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'bent_over_db_row', sets: 3, reps: '10', restSec: 60, rpe: 8 },
        ],
        cooldown: [],
      },
      { day: 'tuesday', isRest: true },
      {
        day: 'wednesday',
        isRest: false,
        title: 'جلسه ۳',
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench_press', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'lat_pulldown', sets: 3, reps: '10', restSec: 90, rpe: 8 },
        ],
        cooldown: [],
      },
      { day: 'thursday', isRest: true },
      { day: 'friday', isRest: true },
    ],
  };

  beforeEach(() => {
    mockWorkoutPlanRepo = {
      archiveActiveByUserId: jest.fn().mockResolvedValue(1),
      create: jest.fn().mockImplementation((plan) =>
        Promise.resolve({ id: 'plan_new', createdAt: new Date(), ...plan })
      ),
    };

    mockWorkoutProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue(mockWorkoutProfile),
    };

    mockDietProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue(mockDietProfile),
    };

    mockAiClient = {
      generate: jest.fn().mockResolvedValue(validRawAiPlan),
    };

    mockRateLimitService = {
      assertFullGenerationAllowed: jest.fn(),
      checkAndTrackFullGeneration: jest.fn().mockResolvedValue(2),
      calculateCurrentLimits: jest.fn().mockReturnValue({
        remaining_full_generations: 2,
        remaining_exercise_swaps: 3,
      }),
    };

    useCase = new GenerateWeeklyWorkoutPlanUseCase(
      mockWorkoutPlanRepo,
      mockWorkoutProfileRepo,
      mockDietProfileRepo,
      mockAiClient,
      mockRateLimitService
    );
  });

  test('should throw ValidationError when DietProfile is missing', async () => {
    mockDietProfileRepo.findByUserId.mockResolvedValue(null);

    await expect(useCase.execute('user_1')).rejects.toThrow(/Complete your diet profile first/);
  });

  test('should throw ValidationError when WorkoutProfile is missing', async () => {
    mockWorkoutProfileRepo.findByUserId.mockResolvedValue(null);

    await expect(useCase.execute('user_1')).rejects.toThrow(/Complete your workout profile first/);
  });

  test('should throw MedicalReferralRequiredError when painLevel >= 7', async () => {
    mockWorkoutProfileRepo.findByUserId.mockResolvedValue({
      ...mockWorkoutProfile,
      painLevel: 8,
      injuries: ['low_back_disc'],
    });

    await expect(useCase.execute('user_1')).rejects.toThrow(MedicalReferralRequiredError);
  });

  test('should throw MedicalReferralRequiredError when referral injury is present', async () => {
    mockWorkoutProfileRepo.findByUserId.mockResolvedValue({
      ...mockWorkoutProfile,
      painLevel: 2,
      injuries: ['heart_condition'], // requiresReferral: true
    });

    await expect(useCase.execute('user_1')).rejects.toThrow(MedicalReferralRequiredError);
  });

  test('should generate plan, archive previous active, and return result', async () => {
    const result = await useCase.execute('user_1');

    expect(mockWorkoutPlanRepo.archiveActiveByUserId).toHaveBeenCalledWith('user_1');
    expect(mockWorkoutPlanRepo.create).toHaveBeenCalled();
    expect(result).toHaveProperty('id', 'plan_new');
    expect(result.days.length).toBe(7);
    expect(result.remaining_full_generations).toBe(2);
    expect(result.remaining_exercise_swaps).toBe(3);
  });

  test('should not consume quota or archive the active plan when the AI fails', async () => {
    mockAiClient.generate.mockRejectedValue(new Error('AI down'));

    await expect(useCase.execute('user_1')).rejects.toThrow('AI down');
    expect(mockRateLimitService.checkAndTrackFullGeneration).not.toHaveBeenCalled();
    expect(mockWorkoutPlanRepo.archiveActiveByUserId).not.toHaveBeenCalled();
  });

  test('should not call the AI when the generation quota is exhausted', async () => {
    mockRateLimitService.assertFullGenerationAllowed.mockImplementation(() => {
      throw new Error('quota');
    });

    await expect(useCase.execute('user_1')).rejects.toThrow('quota');
    expect(mockAiClient.generate).not.toHaveBeenCalled();
  });
});
