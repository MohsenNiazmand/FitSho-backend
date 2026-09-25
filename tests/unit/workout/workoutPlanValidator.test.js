import { validateAndNormalizeWorkoutPlan } from '../../../src/application/workout/workoutPlanValidator.js';
import { ExternalServiceError } from '../../../src/domain/errors/AppError.js';

describe('WorkoutPlanValidator Unit Tests', () => {
  const mockWorkoutProfile = {
    daysPerWeek: 3,
    sessionMinutes: 60,
  };

  const mockAllowedExercises = [
    { id: 'db_bench', name: 'پرس سینه دمبل' },
    { id: 'push_up', name: 'شنا سوئدی' },
    { id: 'lat_pull', name: 'زیربغل لات' },
    { id: 'arm_circles', name: 'چرخش دست‌ها' },
  ];

  const validRawPlan = {
    summary: 'خلاصه تمرین فول بادی',
    notes: {
      progression: 'افزایش اضافه بار تدریجی',
      safety: ['گرم کردن کافی'],
    },
    days: [
      {
        day: 'saturday',
        isRest: false,
        title: 'جلسه اول',
        focus: ['chest'],
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench', sets: 3, reps: '8-10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '12', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      { day: 'sunday', isRest: true },
      {
        day: 'monday',
        isRest: false,
        title: 'جلسه دوم',
        focus: ['back'],
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'lat_pull', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '10', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      { day: 'tuesday', isRest: true },
      {
        day: 'wednesday',
        isRest: false,
        title: 'جلسه سوم',
        focus: ['chest', 'back'],
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'lat_pull', sets: 3, reps: '10', restSec: 90, rpe: 8 },
        ],
        cooldown: [],
      },
      { day: 'thursday', isRest: true },
      { day: 'friday', isRest: true },
    ],
  };

  test('should validate and normalize valid raw plan', () => {
    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: validRawPlan,
      workoutProfile: mockWorkoutProfile,
      allowedExercises: mockAllowedExercises,
    });

    expect(result.summary).toBe('خلاصه تمرین فول بادی');
    expect(result.days.length).toBe(7);

    const sat = result.days.find((d) => d.day === 'saturday');
    expect(sat.isRest).toBe(false);
    expect(sat.main.length).toBe(2);
    expect(sat.main[0]).toHaveProperty('itemId');
    expect(sat.main[0].name).toBe('پرس سینه دمبل');
  });

  test('should preserve zero values before clamping numeric fields', () => {
    const planWithZeroValues = JSON.parse(JSON.stringify(validRawPlan));
    planWithZeroValues.days[0].main[0] = {
      exerciseId: 'db_bench',
      sets: 0,
      reps: '8',
      restSec: 0,
      rpe: 0,
    };

    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: planWithZeroValues,
      workoutProfile: mockWorkoutProfile,
      allowedExercises: mockAllowedExercises,
    });

    expect(result.days[0].main[0]).toMatchObject({
      sets: 1,
      restSec: 0,
      rpe: 1,
    });
  });

  test('should reject training sessions longer than the profile limit', () => {
    const planWithLongSession = JSON.parse(JSON.stringify(validRawPlan));
    planWithLongSession.days[0].durationMin = 75;

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: planWithLongSession,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should throw ExternalServiceError when days count is not 7', () => {
    const badPlan = {
      ...validRawPlan,
      days: validRawPlan.days.slice(0, 5),
    };

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: badPlan,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should drop forbidden/unknown exerciseIds and throw if main exercises < 2', () => {
    const planWithUnknownId = JSON.parse(JSON.stringify(validRawPlan));
    // Replace valid main exercises with invalid unknown exerciseIds
    planWithUnknownId.days[0].main = [
      { exerciseId: 'unknown_magic_press', sets: 3, reps: '10', restSec: 60 },
    ];

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: planWithUnknownId,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(/does not match the expected workout schema/);
  });
});
