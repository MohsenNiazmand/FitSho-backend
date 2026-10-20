import {
  parseRepsAvg,
  isUnilateralMovement,
  estimateExerciseSeconds,
  estimateSessionSeconds,
} from '../../../src/application/workout/workoutTimeEstimator.js';

describe('workoutTimeEstimator Unit Tests', () => {
  describe('parseRepsAvg', () => {
    test('parses ranges like "8-10" and "10 to 12"', () => {
      expect(parseRepsAvg('8-10')).toBe(9);
      expect(parseRepsAvg('10 to 12')).toBe(11);
      expect(parseRepsAvg('12-15')).toBe(13.5);
    });

    test('parses single numbers like "12"', () => {
      expect(parseRepsAvg('12')).toBe(12);
      expect(parseRepsAvg(10)).toBe(10);
    });

    test('handles AMRAP with standard 10 reps', () => {
      expect(parseRepsAvg('AMRAP')).toBe(10);
      expect(parseRepsAvg('amrap')).toBe(10);
    });

    test('falls back to 9 for empty or unparseable input', () => {
      expect(parseRepsAvg('')).toBe(9);
      expect(parseRepsAvg(null)).toBe(9);
      expect(parseRepsAvg('تا ناتوانی')).toBe(9);
    });
  });

  describe('isUnilateralMovement', () => {
    test('detects Persian unilateral indicators', () => {
      expect(isUnilateralMovement({ notes: '۱۰ تکرار برای هر پا' })).toBe(true);
      expect(isUnilateralMovement({ notes: 'تمرکز روی هر طرف' })).toBe(true);
      expect(isUnilateralMovement({ notes: 'حرکت تک پا با دمبل' })).toBe(true);
      expect(isUnilateralMovement({}, { name: 'لانج تک پا' })).toBe(true);
    });

    test('detects English unilateral indicators', () => {
      expect(isUnilateralMovement({ notes: 'single leg Romanian deadlift' })).toBe(true);
      expect(isUnilateralMovement({}, { key: 'single_arm_dumbbell_row' })).toBe(true);
    });

    test('returns false for bilateral movements', () => {
      expect(isUnilateralMovement({ notes: 'پرس سینه با هالتر با کنترل' })).toBe(false);
      expect(isUnilateralMovement({}, { name: 'اسکات پا' })).toBe(false);
    });
  });

  describe('estimateExerciseSeconds', () => {
    test('calculates rep-based exercise with transition overhead', () => {
      // 3 sets x 9 reps: execSec = 9 * 3.5 + 8 = 39.5s. Rest = 60s. Transition = 60s (gym strength).
      // Total = 3 * (39.5 + 60) + 60 = 3 * 99.5 + 60 = 298.5 + 60 = 358.5 ≈ 359s (≈ 6 min)
      const res = estimateExerciseSeconds(
        { sets: 3, reps: '8-10', restSec: 60 },
        { category: 'strength' },
        { isMain: true, location: 'gym' }
      );

      expect(res.isUnilateral).toBe(false);
      expect(res.transitionSec).toBe(60);
      expect(res.seconds).toBeCloseTo(359, -1);
    });

    test('doubles execution time for unilateral movements', () => {
      // Unilateral doubles execution time per set
      const bilateral = estimateExerciseSeconds(
        { sets: 3, reps: '10', restSec: 60, notes: 'دو دست' },
        { category: 'strength' },
        { isMain: false }
      );
      const unilateral = estimateExerciseSeconds(
        { sets: 3, reps: '10', restSec: 60, notes: 'هر طرف ۱۰ تکرار' },
        { category: 'strength' },
        { isMain: false }
      );

      expect(unilateral.isUnilateral).toBe(true);
      expect(unilateral.execSec).toBe(bilateral.execSec * 2);
      expect(unilateral.seconds).toBeGreaterThan(bilateral.seconds);
    });

    test('calculates time-based poses like yoga', () => {
      // 2 sets of 60s hold with 10s rest + 20s transition (home)
      // Total = 2 * (60 + 10) + 20 = 140 + 20 = 160s
      const res = estimateExerciseSeconds(
        { sets: 2, durationSec: 60, restSec: 10 },
        { category: 'flexibility' },
        { isMain: true, location: 'home' }
      );

      expect(res.seconds).toBe(160);
    });
  });

  describe('estimateSessionSeconds', () => {
    test('sums warmup, main, and cooldown items correctly', () => {
      const session = {
        warmup: [{ exerciseId: 'w1', sets: 2, durationSec: 30, restSec: 10 }],
        main: [
          { exerciseId: 'm1', sets: 3, reps: '10', restSec: 60 },
          { exerciseId: 'm2', sets: 3, reps: '10', restSec: 60 },
        ],
        cooldown: [{ exerciseId: 'c1', sets: 1, durationSec: 45, restSec: 10 }],
      };

      const catalogMap = new Map([
        ['w1', { category: 'mobility' }],
        ['m1', { category: 'strength' }],
        ['m2', { category: 'strength' }],
        ['c1', { category: 'flexibility' }],
      ]);

      const totalSec = estimateSessionSeconds(session, catalogMap, { location: 'gym' });
      const minutes = Math.round(totalSec / 60);

      expect(minutes).toBeGreaterThan(12);
      expect(minutes).toBeLessThan(20);
    });
  });
});
