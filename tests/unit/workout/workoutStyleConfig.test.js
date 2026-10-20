import {
  getMainExerciseCounts,
  getVolumeLevers,
  BANNED_MAINS_BY_STYLE,
  UNIVERSAL_EXEMPT_POSES,
  REPETITION_POLICY_BY_STYLE,
} from '../../../src/application/workout/workoutStyleConfig.js';

describe('workoutStyleConfig Unit Tests', () => {
  describe('getMainExerciseCounts', () => {
    test('returns correct count brackets by duration', () => {
      expect(getMainExerciseCounts(30)).toEqual({ min: 3, max: 4, target: 3 });
      expect(getMainExerciseCounts(45)).toEqual({ min: 4, max: 5, target: 4 });
      expect(getMainExerciseCounts(60)).toEqual({ min: 5, max: 7, target: 6 });
      expect(getMainExerciseCounts(75)).toEqual({ min: 6, max: 8, target: 7 });
      expect(getMainExerciseCounts(90)).toEqual({ min: 8, max: 10, target: 8 });
      expect(getMainExerciseCounts(100)).toEqual({ min: 9, max: 12, target: 10 });
    });
  });

  describe('getVolumeLevers', () => {
    test('adjusts sets and rest based on duration for gym styles', () => {
      expect(getVolumeLevers(45)).toEqual({ sets: 3, restSec: 60 });
      expect(getVolumeLevers(60)).toEqual({ sets: 3, restSec: 90 });
      expect(getVolumeLevers(90)).toEqual({ sets: 4, restSec: 90 });
    });

    test('sets time-based levers for yoga and stretching', () => {
      const yoga = getVolumeLevers(60, 'yoga_basic');
      expect(yoga.sets).toBe(1);
      expect(yoga.durationSec).toBe(60);
      expect(yoga.restSec).toBe(10);
    });
  });

  describe('BANNED_MAINS_BY_STYLE', () => {
    test('HIIT bans walking and rehab cycling as mains', () => {
      const hiitBanned = BANNED_MAINS_BY_STYLE.hiit;
      expect(hiitBanned).toContain('brisk_walking');
      expect(hiitBanned).toContain('nordic_walking');
      expect(hiitBanned).toContain('stationary_cycling_rom');
    });

    test('LISS bans stationary_cycling_rom as main', () => {
      expect(BANNED_MAINS_BY_STYLE.liss).toContain('stationary_cycling_rom');
    });
  });

  describe('UNIVERSAL_EXEMPT_POSES', () => {
    test('includes standard opening and closing yoga poses', () => {
      expect(UNIVERSAL_EXEMPT_POSES.has('child_pose') || UNIVERSAL_EXEMPT_POSES.has('childs_pose')).toBe(true);
      expect(UNIVERSAL_EXEMPT_POSES.has('savasana') || UNIVERSAL_EXEMPT_POSES.has('corpse_pose')).toBe(true);
      expect(UNIVERSAL_EXEMPT_POSES.has('cat_cow') || UNIVERSAL_EXEMPT_POSES.has('cat_cow_stretch')).toBe(true);
    });
  });

  describe('REPETITION_POLICY_BY_STYLE', () => {
    test('defines specific repetition policies per style', () => {
      expect(REPETITION_POLICY_BY_STYLE.bro_split).toBe('single_occurrence');
      expect(REPETITION_POLICY_BY_STYLE.hiit).toBe('circuit_variation_40_pct');
      expect(REPETITION_POLICY_BY_STYLE.yoga_basic).toBe('distinct_poses');
    });
  });
});
