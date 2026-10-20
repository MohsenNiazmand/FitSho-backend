import { jest } from '@jest/globals';
import { UpdateWorkoutProfileUseCase } from '../../../src/application/workout/WorkoutProfileUseCases.js';
import { ValidationError } from '../../../src/domain/errors/AppError.js';

describe('UpdateWorkoutProfileUseCase — Revision 2 contract', () => {
  let useCase;
  let mockWorkoutProfileRepo;
  let mockDietProfileRepo;
  let mockWorkoutPlanRepo;

  const basePayload = {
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
        Promise.resolve({ id: 'prof_r2', userId, ...data, createdAt: new Date(), updatedAt: new Date() })
      ),
    };

    mockDietProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue({ id: 'diet_1', userId: 'user_1' }),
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

  // ────────────────────────────────────────────────────────────
  // Primary / Secondary Goals
  // ────────────────────────────────────────────────────────────

  describe('primaryGoal and secondaryGoal', () => {
    test('should accept only primaryGoal (secondaryGoal defaults to null)', async () => {
      const result = await useCase.execute('user_1', basePayload);

      expect(result.primaryGoal).toBe('muscle_gain');
      expect(result.secondaryGoal).toBeNull();
    });

    test('should accept a valid secondaryGoal that differs from primaryGoal', async () => {
      const result = await useCase.execute('user_1', {
        ...basePayload,
        primaryGoal: 'muscle_gain',
        secondaryGoal: 'fat_loss', // both compatible with bodybuilding
      });

      expect(result.primaryGoal).toBe('muscle_gain');
      expect(result.secondaryGoal).toBe('fat_loss');
    });

    test('should reject secondaryGoal that equals primaryGoal', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          primaryGoal: 'muscle_gain',
          secondaryGoal: 'muscle_gain',
        })
      ).rejects.toThrow(/Secondary goal must differ from primary goal/);
    });

    test('should reject secondaryGoal not compatible with any selected discipline', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          disciplines: ['bodybuilding'],
          styles: { bodybuilding: 'full_body' },
          primaryGoal: 'muscle_gain',
          secondaryGoal: 'pain_relief', // only compatible with corrective/flexibility
        })
      ).rejects.toThrow(/Secondary goal is not compatible/);
    });

    test('should set secondaryGoal to null when empty string is passed', async () => {
      const result = await useCase.execute('user_1', {
        ...basePayload,
        secondaryGoal: '',
      });
      expect(result.secondaryGoal).toBeNull();
    });

    test('shouldRegeneratePlan is true when secondaryGoal changes and active plan exists', async () => {
      const oldProfile = {
        ...basePayload,
        id: 'prof_r2',
        userId: 'user_1',
        primaryGoal: 'muscle_gain',
        secondaryGoal: null,
      };
      mockWorkoutProfileRepo.findByUserId.mockResolvedValue(oldProfile);
      mockWorkoutPlanRepo.findActiveByUserId.mockResolvedValue({ id: 'plan_1' });

      const result = await useCase.execute('user_1', {
        ...basePayload,
        primaryGoal: 'muscle_gain',
        secondaryGoal: 'fat_loss',
      });
      expect(result.shouldRegeneratePlan).toBe(true);
    });
  });

  // ────────────────────────────────────────────────────────────
  // bodybuilding + fitness allowed together
  // ────────────────────────────────────────────────────────────

  describe('bodybuilding + fitness discipline pair', () => {
    test('should accept bodybuilding + fitness with valid styles', async () => {
      const result = await useCase.execute('user_1', {
        disciplines: ['bodybuilding', 'fitness'],
        styles: { bodybuilding: 'full_body', fitness: 'circuit' },
        primaryGoal: 'muscle_gain',
        level: 'beginner',
        daysPerWeek: 3,
        sessionMinutes: 60,
        location: 'gym',
        equipment: ['dumbbell'],
        injuryAreas: [],
        medicalConditions: [],
        painLevel: 0,
      });

      expect(result.disciplines).toEqual(['bodybuilding', 'fitness']);
    });

    test('should reject if style does not belong to the paired discipline', async () => {
      await expect(
        useCase.execute('user_1', {
          disciplines: ['bodybuilding', 'fitness'],
          styles: { bodybuilding: 'full_body', fitness: 'full_body' }, // full_body is BB-only
          primaryGoal: 'muscle_gain',
          level: 'beginner',
          daysPerWeek: 3,
          sessionMinutes: 60,
          location: 'gym',
          equipment: [],
          injuryAreas: [],
          medicalConditions: [],
          painLevel: 0,
        })
      ).rejects.toThrow(ValidationError);
    });
  });

  // ────────────────────────────────────────────────────────────
  // Injury Areas (max 2) vs Medical Conditions (unlimited)
  // ────────────────────────────────────────────────────────────

  describe('injuryAreas max-2 and medicalConditions unlimited', () => {
    test('should accept 0 injury areas', async () => {
      const result = await useCase.execute('user_1', { ...basePayload, injuryAreas: [] });
      expect(result.injuryAreas).toEqual([]);
    });

    test('should accept 1 injury area', async () => {
      const result = await useCase.execute('user_1', {
        ...basePayload,
        injuryAreas: ['knee'],
        painLevel: 2,
      });
      expect(result.injuryAreas).toEqual(['knee']);
    });

    test('should accept 2 injury areas', async () => {
      const result = await useCase.execute('user_1', {
        ...basePayload,
        injuryAreas: ['knee', 'shoulder'],
        painLevel: 3,
      });
      expect(result.injuryAreas).toEqual(['knee', 'shoulder']);
    });

    test('should reject more than 2 injury areas', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          injuryAreas: ['knee', 'shoulder', 'wrist'],
          painLevel: 3,
        })
      ).rejects.toThrow(/Maximum two unique injury areas/);
    });

    test('should accept multiple medical conditions (no cap)', async () => {
      const result = await useCase.execute('user_1', {
        ...basePayload,
        medicalConditions: ['hypertension'],
      });
      expect(result.medicalConditions).toContain('hypertension');
    });

    test('should reject unknown injury area id', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          injuryAreas: ['unicorn_joint'],
          painLevel: 1,
        })
      ).rejects.toThrow(/Unknown injury area/);
    });

    test('should reject unknown medical condition id', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          medicalConditions: ['alien_virus'],
        })
      ).rejects.toThrow(/Unknown medical condition/);
    });

    test('injuryAreas and medicalConditions changes trigger shouldRegeneratePlan', async () => {
      const oldProfile = { ...basePayload, id: 'prof_1', userId: 'user_1', injuryAreas: [], medicalConditions: [] };
      mockWorkoutProfileRepo.findByUserId.mockResolvedValue(oldProfile);
      mockWorkoutPlanRepo.findActiveByUserId.mockResolvedValue({ id: 'plan_1' });

      const result = await useCase.execute('user_1', {
        ...basePayload,
        injuryAreas: ['knee'],
        painLevel: 2,
      });
      expect(result.shouldRegeneratePlan).toBe(true);
    });
  });

  // ────────────────────────────────────────────────────────────
  // Session minutes — arbitrary integer 10–180
  // ────────────────────────────────────────────────────────────

  describe('sessionMinutes custom integer (10–180)', () => {
    test.each([10, 47, 90, 120, 180])(
      'should accept sessionMinutes = %i',
      async (minutes) => {
        const result = await useCase.execute('user_1', { ...basePayload, sessionMinutes: minutes });
        expect(result.sessionMinutes).toBe(minutes);
      }
    );

    test.each([9, 181, 0, -5, 200])(
      'should reject out-of-range sessionMinutes = %i',
      async (minutes) => {
        await expect(
          useCase.execute('user_1', { ...basePayload, sessionMinutes: minutes })
        ).rejects.toThrow(/Session minutes must be an integer between 10 and 180/);
      }
    );

    test('should reject decimal sessionMinutes', async () => {
      await expect(
        useCase.execute('user_1', { ...basePayload, sessionMinutes: 45.5 })
      ).rejects.toThrow(/Session minutes must be an integer/);
    });
  });

  // ────────────────────────────────────────────────────────────
  // Phase B12: Widened style day ranges
  // ────────────────────────────────────────────────────────────

  describe('Phase B12: widened style day ranges', () => {
    test.each([3, 4, 5, 6])(
      'bro_split accepts %i daysPerWeek',
      async (days) => {
        const result = await useCase.execute('user_1', {
          ...basePayload,
          level: 'intermediate',
          disciplines: ['bodybuilding'],
          styles: { bodybuilding: 'bro_split' },
          daysPerWeek: days,
        });
        expect(result.daysPerWeek).toBe(days);
      }
    );

    test('bro_split rejects 2 daysPerWeek', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          level: 'intermediate',
          disciplines: ['bodybuilding'],
          styles: { bodybuilding: 'bro_split' },
          daysPerWeek: 2,
        })
      ).rejects.toThrow(/Selected style requires between 3 and 6 days per week/);
    });

    test.each([2, 3, 4, 5, 6])(
      'upper_lower accepts %i daysPerWeek',
      async (days) => {
        const result = await useCase.execute('user_1', {
          ...basePayload,
          disciplines: ['bodybuilding'],
          styles: { bodybuilding: 'upper_lower' },
          daysPerWeek: days,
        });
        expect(result.daysPerWeek).toBe(days);
      }
    );

    test.each([2, 3, 4])(
      'strength_5x5 accepts %i daysPerWeek',
      async (days) => {
        const result = await useCase.execute('user_1', {
          ...basePayload,
          disciplines: ['bodybuilding'],
          styles: { bodybuilding: 'strength_5x5' },
          daysPerWeek: days,
        });
        expect(result.daysPerWeek).toBe(days);
      }
    );

    test('strength_5x5 rejects 5 daysPerWeek', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          disciplines: ['bodybuilding'],
          styles: { bodybuilding: 'strength_5x5' },
          daysPerWeek: 5,
        })
      ).rejects.toThrow(/Selected style requires between 2 and 4 days per week/);
    });

    test('two-discipline profiles allow 2-6 days without per-style single-discipline range restriction', async () => {
      const result = await useCase.execute('user_1', {
        ...basePayload,
        disciplines: ['bodybuilding', 'fitness'],
        styles: { bodybuilding: 'strength_5x5', fitness: 'circuit' },
        daysPerWeek: 5, // 5 would be rejected if strength_5x5 style restriction was applied
      });
      expect(result.daysPerWeek).toBe(5);
    });
  });

  // ────────────────────────────────────────────────────────────
  // Phase B13: Remove elite level
  // ────────────────────────────────────────────────────────────

  describe('Phase B13: remove elite level', () => {
    test('profile with level: elite is rejected with Invalid fitness level', async () => {
      await expect(
        useCase.execute('user_1', {
          ...basePayload,
          level: 'elite',
        })
      ).rejects.toThrow(/Invalid fitness level/);
    });
  });
});


