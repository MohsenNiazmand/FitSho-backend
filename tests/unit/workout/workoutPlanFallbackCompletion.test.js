import {
  applyWorkoutPlanFallbackCompletion,
  isPlanCompletable,
} from '../../../src/application/workout/workoutPlanFallbackCompletion.js';

describe('workoutPlanFallbackCompletion', () => {
  const allowedExercises = [
    { id: 'arm_circles', name: 'چرخش دست', category: 'warmup', pattern: 'mobility', primaryMuscle: 'shoulders' },
    { id: 'db_bench_press', name: 'پرس سینه دمبل', category: 'strength', pattern: 'horizontal_push', primaryMuscle: 'chest' },
    { id: 'push_up', name: 'شنا سوئدی', category: 'strength', pattern: 'horizontal_push', primaryMuscle: 'chest' },
    { id: 'lat_pulldown', name: 'زیربغل سیم‌کش', category: 'strength', pattern: 'vertical_pull', primaryMuscle: 'lats' },
    { id: 'bent_over_db_row', name: 'زیربغل دمبل خم', category: 'strength', pattern: 'horizontal_pull', primaryMuscle: 'back' },
    { id: 'leg_extension_machine', key: 'leg_extension_machine', name: 'جلو پا دستگاه', category: 'strength', pattern: 'squat', primaryMuscle: 'legs' },
    { id: 'lying_leg_curl', key: 'lying_leg_curl', name: 'پشت پا دستگاه خوابیده', category: 'strength', pattern: 'hinge', primaryMuscle: 'legs' },
    { id: 'standing_calf_raise', name: 'ساق پا ایستاده', category: 'strength', pattern: 'ankle', primaryMuscle: 'calves' },
    { id: 'box_jump', name: 'پرش روی جعبه', category: 'power', pattern: 'jump', primaryMuscle: 'legs', contraindications: ['knee_pain'] },
    { id: 'brisk_walking', name: 'پیاده‌روی تند', category: 'cardio', pattern: 'gait', primaryMuscle: 'legs' },
  ];

  const workoutProfile = {
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'full_body' },
    level: 'beginner',
    daysPerWeek: 1,
    sessionMinutes: 60,
    location: 'gym',
  };

  const skeleton = {
    sessions: [
      {
        sessionNumber: 1,
        slots: {
          main: [
            { muscle: 'chest', candidates: ['db_bench_press', 'push_up'] },
            { muscle: 'back', candidates: ['lat_pulldown', 'bent_over_db_row'] },
            { subTarget: 'leg_curl', candidates: ['lying_leg_curl'] },
          ],
        },
        shortlists: {
          chest: ['db_bench_press', 'push_up'],
          back: ['lat_pulldown'],
          legs: ['lying_leg_curl', 'leg_extension_machine'],
        },
      },
    ],
  };

  it('rejects completion when plan time is below 50% of budget', () => {
    const under50Plan = {
      sessions: [
        {
          sessionId: 'session_1',
          sessionNumber: 1,
          warmup: [],
          main: [{ exerciseId: 'push_up', sets: 1, reps: '5', restSec: 30 }], // ~1 minute
          cooldown: [],
        },
      ],
    };

    expect(isPlanCompletable({ plan: under50Plan, workoutProfile, allowedExercises })).toBe(false);
    expect(
      applyWorkoutPlanFallbackCompletion({
        plan: under50Plan,
        workoutProfile,
        allowedExercises,
        skeleton,
      })
    ).toBeNull();
  });

  it('rejects completion when plan contains high-impact exercise under caution mode', () => {
    const cautionProfile = {
      ...workoutProfile,
      injuryAreas: ['knee_pain'],
    };

    const unsafePlan = {
      sessions: [
        {
          sessionId: 'session_1',
          sessionNumber: 1,
          warmup: [],
          main: [
            { exerciseId: 'box_jump', sets: 4, reps: '10', restSec: 60 },
            { exerciseId: 'lat_pulldown', sets: 4, reps: '10', restSec: 60 },
          ],
          cooldown: [],
        },
      ],
    };

    expect(isPlanCompletable({ plan: unsafePlan, workoutProfile: cautionProfile, allowedExercises })).toBe(false);
  });

  it('completes missing skeleton slot and underfilled time from candidate pool', () => {
    // 60 min budget: 50% is 30 min (1800s), 70% floor is 42 min (2520s).
    // Plan with 3 exercises of 3 sets: ~20-25 mins (not quite 42 min)
    const valid55PercentPlan = {
      sessions: [
        {
          sessionId: 'session_1',
          sessionNumber: 1,
          warmup: [{ exerciseId: 'arm_circles', sets: 2, reps: '10', restSec: 30 }],
          main: [
            { exerciseId: 'db_bench_press', sets: 4, reps: '10', restSec: 90 },
            { exerciseId: 'lat_pulldown', sets: 4, reps: '10', restSec: 90 },
            { exerciseId: 'push_up', sets: 4, reps: '10', restSec: 60 },
            { exerciseId: 'bent_over_db_row', sets: 4, reps: '10', restSec: 60 },
          ],
          cooldown: [],
        },
      ],
    };

    const completed = applyWorkoutPlanFallbackCompletion({
      plan: valid55PercentPlan,
      workoutProfile,
      allowedExercises,
      skeleton,
    });

    expect(completed).not.toBeNull();
    const sessionMains = completed.sessions[0].main;
    // Missing leg_curl slot should have been appended
    expect(sessionMains.some((m) => m.exerciseId === 'lying_leg_curl')).toBe(true);
  });
});
