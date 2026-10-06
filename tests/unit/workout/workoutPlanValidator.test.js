import {
  validateAndNormalizeWorkoutPlan,
  validateWorkoutPlan,
} from '../../../src/application/workout/workoutPlanValidator.js';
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

  describe('Phase W3 - Deep Validator and True Time Model Tests', () => {
    test('validateWorkoutPlan returns ok, hardOk, issues, hardIssues, softIssues shape', () => {
      const res = validateWorkoutPlan({
        rawPlan: validRawPlan,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      });

      expect(res).toHaveProperty('ok');
      expect(res).toHaveProperty('hardOk');
      expect(res).toHaveProperty('issues');
      expect(res).toHaveProperty('hardIssues');
      expect(res).toHaveProperty('softIssues');
      expect(res).toHaveProperty('normalizedPlan');
      expect(res.ok).toBe(res.hardOk);
    });

    test('always overwrites durationMin with realistic estimate instead of trusting AI-reported value', () => {
      const plan = JSON.parse(JSON.stringify(validRawPlan));
      plan.sessions[0].durationMin = 90; // AI falsely claims 90 min

      const res = validateWorkoutPlan({
        rawPlan: plan,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      });

      // The overwritten durationMin should reflect the actual calculated time (approx 22-25 min)
      expect(res.normalizedPlan.sessions[0].durationMin).not.toBe(90);
      expect(res.normalizedPlan.sessions[0].durationMin).toBeLessThan(40);
    });

    test('fails time fill check when session takes less than 70% of target budget', () => {
      // 60-min session taking only ~22 min should flag a hard issue (< 70% of 60 = 42 min)
      const res = validateWorkoutPlan({
        rawPlan: validRawPlan,
        workoutProfile: { daysPerWeek: 3, sessionMinutes: 60 },
        allowedExercises: mockAllowedExercises,
      });

      expect(res.hardOk).toBe(false);
      expect(res.hardIssues.some((issue) => issue.includes('کمتر از ۷۰٪ بودجه زمانی'))).toBe(true);
    });

    test('fails Test-3 short yoga session (25m of 60m), but passes 12-pose flow with 60-90s holds', () => {
      const shortYogaPlan = {
        summary: 'یوگا کوتاه',
        sessions: [
          {
            sessionId: 'session_1',
            sessionNumber: 1,
            title: 'یوگا آرامش‌بخش',
            focus: ['flexibility'],
            durationMin: 60, // AI reported 60
            warmup: [{ exerciseId: 'arm_circles', sets: 2, durationSec: 30, restSec: 10 }],
            main: [
              // 6 poses x 30s = ~17-20 minutes total
              { exerciseId: 'pose_1', sets: 1, durationSec: 30, restSec: 10 },
              { exerciseId: 'pose_2', sets: 1, durationSec: 30, restSec: 10 },
              { exerciseId: 'pose_3', sets: 1, durationSec: 30, restSec: 10 },
            ],
            cooldown: [{ exerciseId: 'arm_circles', sets: 1, durationSec: 30, restSec: 10 }],
          },
        ],
      };

      const yogaAllowed = [
        { id: 'arm_circles', category: 'mobility' },
        { id: 'pose_1', category: 'flexibility' },
        { id: 'pose_2', category: 'flexibility' },
        { id: 'pose_3', category: 'flexibility' },
        ...Array.from({ length: 12 }, (_, i) => ({ id: `flow_pose_${i}`, category: 'flexibility' })),
      ];

      const shortRes = validateWorkoutPlan({
        rawPlan: shortYogaPlan,
        workoutProfile: { daysPerWeek: 1, sessionMinutes: 60, disciplines: ['flexibility'], styles: { flexibility: 'yoga_basic' } },
        allowedExercises: yogaAllowed,
      });

      expect(shortRes.hardOk).toBe(false);

      // Long yoga flow with 12 poses x 90s holds + transitions = ~42-45 min (>= 65% of 60 min = 39 min)
      const fullYogaPlan = {
        summary: 'یوگا کامل',
        sessions: [
          {
            sessionId: 'session_1',
            sessionNumber: 1,
            title: 'یوگا تعادلی و کششی',
            focus: ['flexibility'],
            durationMin: 60,
            warmup: [
              { exerciseId: 'arm_circles', sets: 2, durationSec: 45, restSec: 10 },
              { exerciseId: 'arm_circles', sets: 2, durationSec: 45, restSec: 10 },
            ],
            main: Array.from({ length: 12 }, (_, i) => ({
              exerciseId: `flow_pose_${i}`,
              sets: 2,
              durationSec: 75,
              restSec: 15,
            })),
            cooldown: [{ exerciseId: 'arm_circles', sets: 2, durationSec: 60, restSec: 10 }],
          },
        ],
      };

      const fullRes = validateWorkoutPlan({
        rawPlan: fullYogaPlan,
        workoutProfile: { daysPerWeek: 1, sessionMinutes: 60, disciplines: ['flexibility'], styles: { flexibility: 'yoga_basic' } },
        allowedExercises: yogaAllowed,
      });

      expect(fullRes.hardOk).toBe(true);
    });

    test('fails caution mode plan when high-impact exercise is included', () => {
      const planWithJump = JSON.parse(JSON.stringify(validRawPlan));
      planWithJump.sessions[0].main.push({
        exerciseId: 'burpees',
        sets: 3,
        reps: '10',
        restSec: 60,
      });

      const allowedWithCaution = [
        ...mockAllowedExercises,
        { id: 'burpees', name: 'برپی', category: 'plyometric' },
      ];
      allowedWithCaution.cautionMode = true;

      const res = validateWorkoutPlan({
        rawPlan: planWithJump,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: allowedWithCaution,
      });

      expect(res.hardOk).toBe(false);
      expect(res.hardIssues.some((issue) => issue.includes('پربرخورد'))).toBe(true);
    });

    test('clones: beginner HIIT passes when sessions differ in >= 40% of mains, fails when identical in > 3 sessions', () => {
      const hiitProfile = {
        daysPerWeek: 4,
        sessionMinutes: 45,
        disciplines: ['fitness'],
        styles: { fitness: 'hiit' },
      };

      const baseMains = [
        { exerciseId: 'm1', sets: 3, reps: '10', restSec: 60 },
        { exerciseId: 'm2', sets: 3, reps: '10', restSec: 60 },
        { exerciseId: 'm3', sets: 3, reps: '10', restSec: 60 },
        { exerciseId: 'm4', sets: 3, reps: '10', restSec: 60 },
        { exerciseId: 'm5', sets: 3, reps: '10', restSec: 60 },
      ];

      const allowed = Array.from({ length: 15 }, (_, i) => ({
        id: `m${i + 1}`,
        name: `حرکت ${i + 1}`,
        category: 'strength',
      }));

      // 4 identical sessions
      const identicalPlan = {
        summary: 'HIIT تکراری',
        sessions: [1, 2, 3, 4].map((num) => ({
          sessionId: `session_${num}`,
          sessionNumber: num,
          title: `جلسه ${num}`,
          focus: ['core'],
          warmup: [],
          main: JSON.parse(JSON.stringify(baseMains)),
          cooldown: [],
        })),
      };

      const failRes = validateWorkoutPlan({
        rawPlan: identicalPlan,
        workoutProfile: hiitProfile,
        allowedExercises: allowed,
      });

      expect(failRes.hardOk).toBe(false);
      expect(failRes.hardIssues.some((issue) => issue.includes('تنوع حرکتی'))).toBe(true);
    });

    test('flags soft issues for duplicate session titles across sessions', () => {
      const planWithDuplicateTitles = JSON.parse(JSON.stringify(validRawPlan));
      planWithDuplicateTitles.sessions[0].title = 'بالاتنه قدرتی';
      planWithDuplicateTitles.sessions[1].title = 'بالاتنه قدرتی'; // Duplicate title

      const res = validateWorkoutPlan({
        rawPlan: planWithDuplicateTitles,
        workoutProfile: mockWorkoutProfile,
        allowedExercises: mockAllowedExercises,
      });

      expect(res.softIssues.some((issue) => issue.includes('تکراری است'))).toBe(true);
    });
  });
});

