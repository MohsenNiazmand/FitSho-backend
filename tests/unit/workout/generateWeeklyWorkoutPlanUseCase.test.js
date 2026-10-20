import { jest } from '@jest/globals';
import prisma from '../../../src/infrastructure/database/prisma.js';
import { GenerateWeeklyWorkoutPlanUseCase } from '../../../src/application/workout/GenerateWeeklyWorkoutPlanUseCase.js';
import {
  ExternalServiceError,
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
    primaryGoal: 'muscle_gain',
    level: 'beginner',
    daysPerWeek: 3,
    sessionMinutes: 30,
    location: 'gym',
    equipment: ['dumbbell', 'bench'],
    injuryAreas: [],
    medicalConditions: [],
    painLevel: 0,
    fullWorkoutGenerationsCount: 0,
  };

  const validRawAiPlan = {
    summary: 'برنامه تمرینی هوشمند',
    notes: { progression: 'افزایش تدریجی وزنه', safety: ['گرم کردن قبل از شروع'] },
    sessions: [
      {
        sessionId: 'session_1',
        sessionNumber: 1,
        title: 'جلسه ۱ - سینه و دست',
        focus: ['chest'],
        durationMin: 30,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench_press', sets: 3, reps: '8-10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '12', restSec: 60, rpe: 7 },
          { exerciseId: 'lat_pulldown', sets: 3, reps: '10', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      {
        sessionId: 'session_2',
        sessionNumber: 2,
        title: 'جلسه ۲ - زیربغل و پشت',
        focus: ['back'],
        durationMin: 30,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'lat_pulldown', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'bent_over_db_row', sets: 3, reps: '10', restSec: 60, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '10', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      {
        sessionId: 'session_3',
        sessionNumber: 3,
        title: 'جلسه ۳ - تمرین ترکیبی بالاتنه',
        focus: ['chest', 'back'],
        durationMin: 30,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench_press', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'lat_pulldown', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'bent_over_db_row', sets: 3, reps: '10', restSec: 60, rpe: 8 },
        ],
        cooldown: [],
      },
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

    jest.spyOn(prisma.exercise, 'findMany').mockResolvedValue([
      { key: 'arm_circles', name: 'چرخش دست‌ها', category: 'warmup', pattern: 'mobility', primaryMuscle: 'shoulders', equipment: ['none'], locations: ['gym', 'home'], levels: ['beginner', 'intermediate', 'advanced'], disciplines: ['bodybuilding'], contraindications: [], isActive: true },
      { key: 'db_bench_press', name: 'پرس سینه دمبل', category: 'strength', pattern: 'horizontal_push', primaryMuscle: 'chest', equipment: ['dumbbell', 'bench'], locations: ['gym'], levels: ['beginner'], disciplines: ['bodybuilding'], contraindications: [], isActive: true },
      { key: 'push_up', name: 'شنا سوئدی', category: 'strength', pattern: 'horizontal_push', primaryMuscle: 'chest', equipment: ['none'], locations: ['gym', 'home'], levels: ['beginner'], disciplines: ['bodybuilding'], contraindications: [], isActive: true },
      { key: 'lat_pulldown', name: 'زیربغل سیم‌کش', category: 'strength', pattern: 'vertical_pull', primaryMuscle: 'lats', equipment: ['cable'], locations: ['gym'], levels: ['beginner'], disciplines: ['bodybuilding'], contraindications: [], isActive: true },
      { key: 'bent_over_db_row', name: 'زیربغل دمبل خم', category: 'strength', pattern: 'horizontal_pull', primaryMuscle: 'back', equipment: ['dumbbell'], locations: ['gym'], levels: ['beginner'], disciplines: ['bodybuilding'], contraindications: [], isActive: true },
    ]);

    useCase = new GenerateWeeklyWorkoutPlanUseCase(
      mockWorkoutPlanRepo,
      mockWorkoutProfileRepo,
      mockDietProfileRepo,
      mockAiClient,
      mockRateLimitService
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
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
      injuryAreas: ['low_back_disc'],
    });

    await expect(useCase.execute('user_1')).rejects.toThrow(MedicalReferralRequiredError);
  });

  test('should throw MedicalReferralRequiredError when referral medical condition is present', async () => {
    mockWorkoutProfileRepo.findByUserId.mockResolvedValue({
      ...mockWorkoutProfile,
      painLevel: 2,
      medicalConditions: ['heart_condition'], // requiresReferral: true
    });

    await expect(useCase.execute('user_1')).rejects.toThrow(MedicalReferralRequiredError);
  });

  test('should generate plan, archive previous active, and return result', async () => {
    const result = await useCase.execute('user_1');

    expect(mockWorkoutPlanRepo.archiveActiveByUserId).toHaveBeenCalledWith('user_1');
    expect(mockWorkoutPlanRepo.create).toHaveBeenCalled();
    expect(result).toHaveProperty('id', 'plan_new');
    expect(result.sessions.length).toBe(3);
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

  test('valid second attempt succeeds and consumes quota once', async () => {
    mockAiClient.generate
      .mockRejectedValueOnce(
        new ExternalServiceError('AI workout plan generation was truncated due to token limit')
      )
      .mockResolvedValueOnce(validRawAiPlan);

    const result = await useCase.execute('user_1');

    expect(mockAiClient.generate).toHaveBeenCalledTimes(2);
    expect(mockRateLimitService.checkAndTrackFullGeneration).toHaveBeenCalledTimes(1);
    expect(mockWorkoutPlanRepo.archiveActiveByUserId).toHaveBeenCalledTimes(1);
    expect(mockWorkoutPlanRepo.create).toHaveBeenCalledTimes(1);
    expect(result).toHaveProperty('id', 'plan_new');
  });

  test('two failures in AI generation throw ExternalServiceError and never consume quota', async () => {
    mockAiClient.generate.mockRejectedValue(
      new ExternalServiceError('AI returned invalid JSON for workout plan')
    );

    await expect(useCase.execute('user_1')).rejects.toThrow(ExternalServiceError);
    expect(mockAiClient.generate).toHaveBeenCalledTimes(2);
    expect(mockRateLimitService.checkAndTrackFullGeneration).not.toHaveBeenCalled();
    expect(mockWorkoutPlanRepo.archiveActiveByUserId).not.toHaveBeenCalled();
    expect(mockWorkoutPlanRepo.create).not.toHaveBeenCalled();
  });

  test('retries once when plan has hard validation issues and injects Persian issues into prompt', async () => {
    const invalidFirstPlan = {
      ...validRawAiPlan,
      sessions: [
        {
          ...validRawAiPlan.sessions[0],
          main: [{ exerciseId: 'db_bench_press', sets: 1, reps: '5', restSec: 30 }], // too few exercises / < 70% time
        },
        validRawAiPlan.sessions[1],
        validRawAiPlan.sessions[2],
      ],
    };

    mockAiClient.generate
      .mockResolvedValueOnce(invalidFirstPlan)
      .mockResolvedValueOnce(validRawAiPlan);

    const result = await useCase.execute('user_1');

    expect(mockAiClient.generate).toHaveBeenCalledTimes(2);
    const retryCallArgs = mockAiClient.generate.mock.calls[1][0];
    expect(retryCallArgs.user).toContain('نکات اصلاحی برای رفع مشکلات تلاش قبلی:');
    expect(result).toHaveProperty('id', 'plan_new');
  });

  test('retries once when plan has duplicate session titles', async () => {
    const duplicateTitlePlan = {
      ...validRawAiPlan,
      sessions: validRawAiPlan.sessions.map((s) => ({
        ...s,
        title: 'جلسه تمرینی یکسان',
      })),
    };

    mockAiClient.generate
      .mockResolvedValueOnce(duplicateTitlePlan)
      .mockResolvedValueOnce(validRawAiPlan);

    const result = await useCase.execute('user_1');

    expect(mockAiClient.generate).toHaveBeenCalledTimes(2);
    const retryCallArgs = mockAiClient.generate.mock.calls[1][0];
    expect(retryCallArgs.user).toContain('عنوان جلسات');
    expect(result).toHaveProperty('id', 'plan_new');
  });

  test('keeps acceptable first plan when retry fails with error', async () => {
    const duplicateTitlePlan = {
      ...validRawAiPlan,
      sessions: validRawAiPlan.sessions.map((s) => ({
        ...s,
        title: 'جلسه تمرینی یکسان',
      })),
    };

    mockAiClient.generate
      .mockResolvedValueOnce(duplicateTitlePlan)
      .mockRejectedValueOnce(new ExternalServiceError('AI service unavailable'));

    const result = await useCase.execute('user_1');

    expect(mockAiClient.generate).toHaveBeenCalledTimes(2);
    expect(result).toHaveProperty('id', 'plan_new');
    expect(mockWorkoutPlanRepo.create).toHaveBeenCalled();
  });

  test('applies fallback completion in code when plans are underfilled but completable', async () => {
    // 30 min budget -> 50% is 15 min (900s), 70% is 21 min (1260s).
    // An underfilled plan with ~17.7 min per session (2 main exercises with 3 sets, 90s rest)
    const underfilledPlan = {
      ...validRawAiPlan,
      sessions: validRawAiPlan.sessions.map((s) => ({
        ...s,
        main: [
          { exerciseId: 'db_bench_press', sets: 3, reps: '8-10', restSec: 90, rpe: 7 },
          { exerciseId: 'lat_pulldown', sets: 3, reps: '8-10', restSec: 90, rpe: 7 },
        ],
      })),
    };

    mockAiClient.generate
      .mockResolvedValueOnce(underfilledPlan)
      .mockResolvedValueOnce(underfilledPlan);

    const result = await useCase.execute('user_1');

    expect(result).toHaveProperty('id', 'plan_new');
    expect(mockWorkoutPlanRepo.create).toHaveBeenCalled();
  });
});
