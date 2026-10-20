import { validateAndNormalizeWorkoutPlan } from '../../../src/application/workout/workoutPlanValidator.js';
import { ExternalServiceError } from '../../../src/domain/errors/AppError.js';

describe('WorkoutPlanValidator — Revision 2 session-based contract', () => {
  const mockProfile = { daysPerWeek: 3, sessionMinutes: 60 };

  const mockExercises = [
    { id: 'ex_a', name: 'تمرین آلفا' },
    { id: 'ex_b', name: 'تمرین بتا' },
    { id: 'ex_c', name: 'تمرین گاما' },
    { id: 'ex_warm', name: 'گرم کردن' },
    { id: 'ex_cool', name: 'سرد کردن' },
  ];

  function makeSession(n, overrides = {}) {
    return {
      sessionId: `session_${n}`,
      sessionNumber: n,
      title: `جلسه ${n}`,
      focus: ['chest'],
      durationMin: 60,
      warmup: [{ exerciseId: 'ex_warm', sets: 2, reps: '10', restSec: 30, rpe: 5 }],
      main: [
        { exerciseId: 'ex_a', sets: 3, reps: '8-10', restSec: 90, rpe: 8 },
        { exerciseId: 'ex_b', sets: 3, reps: '12', restSec: 60, rpe: 7 },
        { exerciseId: 'ex_c', sets: 3, reps: '10', restSec: 60, rpe: 7 },
      ],
      cooldown: [{ exerciseId: 'ex_cool', sets: 1, reps: null, durationSec: 30, restSec: 30, rpe: 4 }],
      ...overrides,
    };
  }

  function validPlan(n = 3) {
    return {
      summary: 'خلاصه برنامه',
      notes: { progression: 'پیشرفت تدریجی', safety: ['گرم کردن'] },
      sessions: Array.from({ length: n }, (_, i) => makeSession(i + 1)),
    };
  }

  // ────────────────────────────────────────────────────────────
  // Session count must match daysPerWeek
  // ────────────────────────────────────────────────────────────

  test.each([2, 3, 4, 6])(
    'should validate plan with exactly %i sessions (daysPerWeek matches)',
    (n) => {
      const result = validateAndNormalizeWorkoutPlan({
        rawPlan: validPlan(n),
        workoutProfile: { daysPerWeek: n, sessionMinutes: 60 },
        allowedExercises: mockExercises,
      });
      expect(result.sessions.length).toBe(n);
    }
  );

  test('should throw when session count does not match daysPerWeek', () => {
    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: validPlan(2), // only 2 sessions
        workoutProfile: mockProfile,  // expects 3
        allowedExercises: mockExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  // ────────────────────────────────────────────────────────────
  // sessionId must be contiguous session_1..session_N
  // ────────────────────────────────────────────────────────────

  test('should throw for non-contiguous session IDs (session_1, session_3 instead of session_1, session_2, session_3)', () => {
    const plan = validPlan(3);
    plan.sessions[1].sessionId = 'session_3';
    plan.sessions[1].sessionNumber = 3;

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockProfile,
        allowedExercises: mockExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should throw when sessionNumber does not match index (1-based)', () => {
    const plan = validPlan(3);
    plan.sessions[0].sessionNumber = 2; // should be 1

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockProfile,
        allowedExercises: mockExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should throw for duplicate sessionId', () => {
    const plan = validPlan(3);
    plan.sessions[2].sessionId = 'session_1'; // duplicate
    plan.sessions[2].sessionNumber = 1;

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockProfile,
        allowedExercises: mockExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  // ────────────────────────────────────────────────────────────
  // No weekday / isRest fields allowed
  // ────────────────────────────────────────────────────────────

  test('should not include any weekday or isRest fields in normalized output', () => {
    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: validPlan(3),
      workoutProfile: mockProfile,
      allowedExercises: mockExercises,
    });

    result.sessions.forEach((session) => {
      expect(session).not.toHaveProperty('day');
      expect(session).not.toHaveProperty('isRest');
    });
  });

  // ────────────────────────────────────────────────────────────
  // Duration enforcement
  // ────────────────────────────────────────────────────────────

  test('should throw when a session durationMin exceeds sessionMinutes', () => {
    const plan = validPlan(3);
    plan.sessions[0].durationMin = 90; // exceeds limit of 60

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockProfile,
        allowedExercises: mockExercises,
      })
    ).toThrow(ExternalServiceError);
  });

  test('should accept durationMin equal to sessionMinutes', () => {
    const plan = validPlan(3);
    plan.sessions[0].durationMin = 60; // exactly the limit

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockProfile,
        allowedExercises: mockExercises,
      })
    ).not.toThrow();
  });

  // ────────────────────────────────────────────────────────────
  // Duplicate exercise prevention within a session
  // ────────────────────────────────────────────────────────────

  test('should drop duplicate exerciseId within the same session (used in warmup + main)', () => {
    const plan = validPlan(3);
    // ex_a appears in main; now also add it to warmup — duplicate should be dropped
    plan.sessions[0].warmup = [
      { exerciseId: 'ex_a', sets: 2, reps: '10', restSec: 30, rpe: 5 }, // dup
    ];

    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: plan,
      workoutProfile: mockProfile,
      allowedExercises: mockExercises,
    });

    // After normalization, ex_a should appear only once across warmup+main
    const allIds = [
      ...result.sessions[0].warmup.map((e) => e.exerciseId),
      ...result.sessions[0].main.map((e) => e.exerciseId),
    ];
    const unique = new Set(allIds);
    expect(unique.size).toBe(allIds.length);
  });

  // ────────────────────────────────────────────────────────────
  // Unknown exercise ID handling
  // ────────────────────────────────────────────────────────────

  test('should drop unknown exerciseIds and throw if main < 2', () => {
    const plan = validPlan(3);
    plan.sessions[0].main = [
      { exerciseId: 'unknown_id_x', sets: 3, reps: '10', restSec: 90 },
    ];

    expect(() =>
      validateAndNormalizeWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockProfile,
        allowedExercises: mockExercises,
      })
    ).toThrow(/does not match the expected workout schema/);
  });

  // ────────────────────────────────────────────────────────────
  // Output fields are correctly normalized
  // ────────────────────────────────────────────────────────────

  test('each normalized session should have itemId assigned to every exercise', () => {
    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: validPlan(3),
      workoutProfile: mockProfile,
      allowedExercises: mockExercises,
    });

    result.sessions.forEach((session) => {
      [...session.warmup, ...session.main, ...session.cooldown].forEach((item) => {
        expect(typeof item.itemId).toBe('string');
        expect(item.itemId.length).toBeGreaterThan(0);
      });
    });
  });

  test('normalized session should have name from allowedExercises catalog', () => {
    const result = validateAndNormalizeWorkoutPlan({
      rawPlan: validPlan(3),
      workoutProfile: mockProfile,
      allowedExercises: mockExercises,
    });

    const firstMain = result.sessions[0].main[0];
    expect(firstMain.name).toBe('تمرین آلفا');
  });
});
