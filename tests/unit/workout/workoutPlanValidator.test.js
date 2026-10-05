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
    sessions: [
      {
        sessionId: 'session_1',
        sessionNumber: 1,
        title: 'جلسه اول',
        focus: ['chest'],
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench', sets: 3, reps: '8-10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '12', restSec: 60, rpe: 7 },
          { exerciseId: 'lat_pull', sets: 3, reps: '10', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      {
        sessionId: 'session_2',
        sessionNumber: 2,
        title: 'جلسه دوم',
        focus: ['back'],
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'lat_pull', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '10', restSec: 60, rpe: 7 },
          { exerciseId: 'db_bench', sets: 3, reps: '10', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
      {
        sessionId: 'session_3',
        sessionNumber: 3,
        title: 'جلسه سوم',
        focus: ['chest', 'back'],
        durationMin: 60,
        warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
        main: [
          { exerciseId: 'db_bench', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'lat_pull', sets: 3, reps: '10', restSec: 90, rpe: 8 },
          { exerciseId: 'push_up', sets: 3, reps: '10', restSec: 60, rpe: 7 },
        ],
        cooldown: [],
      },
    ],
  };

  test('should validate and normalize valid raw plan', () => {
    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: validRawPlan,
      workoutProfile: mockWorkoutProfile,
      allowedExercises: mockAllowedExercises,
    });

    expect(result.summary).toBe('خلاصه تمرین فول بادی');
    expect(result.sessions.length).toBe(3);

    const s1 = result.sessions.find((s) => s.sessionId === 'session_1');
    expect(s1.main.length).toBe(3);
    expect(s1.main[0]).toHaveProperty('itemId');
    expect(s1.main[0].name).toBe('پرس سینه دمبل');
  });

  test('should preserve zero values before clamping numeric fields', () => {
    const planWithZeroValues = JSON.parse(JSON.stringify(validRawPlan));
    planWithZeroValues.sessions[0].main[0] = {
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

    expect(result.sessions[0].main[0]).toMatchObject({
      sets: 1,
      restSec: 0,
      rpe: 1,
    });
  });

  test('should reject training sessions longer than the profile limit * 1.15', () => {
    const planWithLongSession = JSON.parse(JSON.stringify(validRawPlan));
    planWithLongSession.sessions[0].durationMin = 75;

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: planWithLongSession,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should throw ExternalServiceError when sessions count does not match daysPerWeek', () => {
    const badPlan = {
      ...validRawPlan,
      sessions: validRawPlan.sessions.slice(0, 2),
    };

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: badPlan,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should drop forbidden/unknown exerciseIds and throw if main exercises < min required', () => {
    const planWithUnknownId = JSON.parse(JSON.stringify(validRawPlan));
    planWithUnknownId.sessions[0].main = [
      { exerciseId: 'unknown_magic_press', sets: 3, reps: '10', restSec: 60 },
      { exerciseId: 'push_up', sets: 3, reps: '10', restSec: 60 },
    ];

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: planWithUnknownId,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(/does not match the expected workout schema/);
  });

  test('should reject sessions with empty focus', () => {
    const planWithEmptyFocus = JSON.parse(JSON.stringify(validRawPlan));
    planWithEmptyFocus.sessions[0].focus = [];

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: planWithEmptyFocus,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should allow 2 main exercises when sessionMinutes < 30', () => {
    const shortProfile = { daysPerWeek: 1, sessionMinutes: 25 };
    const shortPlan = {
      summary: 'کوتاه',
      sessions: [
        {
          sessionId: 'session_1',
          sessionNumber: 1,
          title: 'جلسه ۱',
          focus: ['full_body'],
          durationMin: 25,
          warmup: [],
          main: [
            { exerciseId: 'db_bench', sets: 2, reps: '10', restSec: 45 },
            { exerciseId: 'push_up', sets: 2, reps: '10', restSec: 45 },
          ],
          cooldown: [],
        },
      ],
    };

    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: shortPlan,
      workoutProfile: shortProfile,
      allowedExercises: mockAllowedExercises,
    });

    expect(result.sessions[0].main.length).toBe(2);
  });

  test('should reject 2 main exercises when sessionMinutes >= 30', () => {
    const mediumProfile = { daysPerWeek: 1, sessionMinutes: 30 };
    const planWithTwoMain = {
      summary: 'کوتاه',
      sessions: [
        {
          sessionId: 'session_1',
          sessionNumber: 1,
          title: 'جلسه ۱',
          focus: ['full_body'],
          durationMin: 30,
          warmup: [],
          main: [
            { exerciseId: 'db_bench', sets: 2, reps: '10', restSec: 45 },
            { exerciseId: 'push_up', sets: 2, reps: '10', restSec: 45 },
          ],
          cooldown: [],
        },
      ],
    };

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: planWithTwoMain,
        workoutProfile: mediumProfile,
        allowedExercises: mockAllowedExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should clamp durationMin to estimate when slightly over nominal budget (<= sessionMinutes * 1.15)', () => {
    const planWithSlightOver = JSON.parse(JSON.stringify(validRawPlan));
    planWithSlightOver.sessions[0].durationMin = 65; // 60 * 1.15 = 69, so 65 is slightly over

    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: planWithSlightOver,
      workoutProfile: mockWorkoutProfile,
      allowedExercises: mockAllowedExercises,
    });

    // It should not throw, and durationMin should be clamped to estimate
    expect(result.sessions[0].durationMin).toBeLessThanOrEqual(69);
    expect(result.sessions[0].durationMin).toBeGreaterThan(0);
  });
});
