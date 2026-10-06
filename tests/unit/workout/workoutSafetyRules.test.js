import {
  classifyImpact,
  getExtraContraindications,
  isDeepKneeFlexion,
  detectLowerLimbCaution,
  normalizePersianText,
  HIGH_IMPACT_PATTERNS,
  LOW_IMPACT_PATTERNS,
} from '../../../src/application/workout/workoutSafetyRules.js';

describe('workoutSafetyRules Unit Tests', () => {
  describe('normalizePersianText', () => {
    test('converts Arabic yeh and kaf, and strips ZWNJ', () => {
      const input = 'پلاتين\u200Cدر ران \u0643رد';
      const output = normalizePersianText(input);
      expect(output).toBe('پلاتین در ران کرد');
    });

    test('handles empty or non-string inputs gracefully', () => {
      expect(normalizePersianText('')).toBe('');
      expect(normalizePersianText(null)).toBe('');
      expect(normalizePersianText(undefined)).toBe('');
    });
  });

  describe('classifyImpact', () => {
    test('classifies plyometric category as high impact', () => {
      expect(classifyImpact({ category: 'plyometric', key: 'box_hop' })).toBe('high');
    });

    test('classifies high impact patterns as high impact', () => {
      expect(classifyImpact({ category: 'cardio', key: 'standard_mountain_climbers' })).toBe('high');
      expect(classifyImpact({ category: 'cardio', key: 'shadow_boxing' })).toBe('high');
      expect(classifyImpact({ category: 'strength', key: 'jump_squat' })).toBe('high');
      expect(classifyImpact({ category: 'cardio', key: 'burpees' })).toBe('high');
      expect(classifyImpact({ category: 'cardio', key: 'high_knees' })).toBe('high');
      expect(classifyImpact({ category: 'cardio', key: 'jump_rope' })).toBe('high');
      expect(classifyImpact({ category: 'cardio', key: 'jumping_jacks' })).toBe('high');
      expect(classifyImpact({ category: 'cardio', key: 'battle_ropes' })).toBe('high');
    });

    test('classifies low impact categories and patterns as low impact', () => {
      expect(classifyImpact({ category: 'mobility', key: 'arm_circles' })).toBe('low');
      expect(classifyImpact({ category: 'flexibility', key: 'hamstring_stretch' })).toBe('low');
      expect(classifyImpact({ category: 'balance', key: 'single_leg_balance' })).toBe('low');
      expect(classifyImpact({ category: 'cardio', key: 'brisk_walking' })).toBe('low');
      expect(classifyImpact({ category: 'cardio', key: 'elliptical_trainer' })).toBe('low');
      expect(classifyImpact({ category: 'cardio', key: 'stationary_bike' })).toBe('low');
      expect(classifyImpact({ category: 'cardio', key: 'rowing_machine' })).toBe('low');
    });

    test('classifies general gym movements as moderate impact', () => {
      expect(classifyImpact({ category: 'strength', key: 'bench_press' })).toBe('moderate');
      expect(classifyImpact({ category: 'strength', key: 'bicep_curl' })).toBe('moderate');
      expect(classifyImpact({ category: 'strength', key: 'lat_pulldown' })).toBe('moderate');
    });
  });

  describe('getExtraContraindications', () => {
    test('returns knee and hip for mountain climbers', () => {
      const contra = getExtraContraindications('standard_mountain_climbers');
      expect(contra).toContain('knee');
      expect(contra).toContain('hip');
    });

    test('returns knee, hip, ankle for shadow_boxing', () => {
      const contra = getExtraContraindications('shadow_boxing');
      expect(contra).toContain('knee');
      expect(contra).toContain('hip');
      expect(contra).toContain('ankle');
    });

    test('dynamically adds knee to rowing_machine when painLevel >= 5', () => {
      expect(getExtraContraindications('rowing_machine', { painLevel: 4 })).not.toContain('knee');
      expect(getExtraContraindications('rowing_machine', { painLevel: 5 })).toContain('knee');
      expect(getExtraContraindications('rowing_machine', { painLevel: 7 })).toContain('knee');
    });
  });

  describe('isDeepKneeFlexion', () => {
    test('identifies deep knee flexion movements', () => {
      expect(isDeepKneeFlexion({ key: 'pistol_squat' })).toBe(true);
      expect(isDeepKneeFlexion({ key: 'barbell_back_squat' })).toBe(true);
      expect(isDeepKneeFlexion({ key: 'bulgarian_split_squat' })).toBe(true);
    });

    test('does not flag gentle knee rehab movements', () => {
      expect(isDeepKneeFlexion({ key: 'chair_squat' })).toBe(false);
      expect(isDeepKneeFlexion({ key: 'wall_ball_mini_squat' })).toBe(false);
      expect(isDeepKneeFlexion({ key: 'bench_press' })).toBe(false);
    });
  });

  describe('detectLowerLimbCaution', () => {
    test('returns true when injuryAreas contains lower-limb regions', () => {
      expect(detectLowerLimbCaution({ injuryAreas: ['knee'] })).toBe(true);
      expect(detectLowerLimbCaution({ injuryAreas: ['hip'] })).toBe(true);
      expect(detectLowerLimbCaution({ injuryAreas: ['ankle'] })).toBe(true);
      expect(detectLowerLimbCaution({ injuryAreas: ['low_back_disc'] })).toBe(true);
      expect(detectLowerLimbCaution({ injuryAreas: ['low_back_pain'] })).toBe(true);
    });

    test('returns true for Persian surgery/implant notes with lower-limb keywords even with empty injuryAreas', () => {
      // The real note from test 2
      const profile = {
        injuryAreas: [],
        injuryNotes: 'توی ران و ساق پا پلاتین بوده جراحی کردم',
      };
      expect(detectLowerLimbCaution(profile)).toBe(true);
    });

    test('returns true for meniscus surgery note', () => {
      const profile = {
        injuryAreas: [],
        injuryNotes: 'عمل منیسک زانو داشتم',
      };
      expect(detectLowerLimbCaution(profile)).toBe(true);
    });

    test('returns false when notes mention surgery without lower limb words', () => {
      const profile = {
        injuryAreas: [],
        injuryNotes: 'جراحی روی شانه و مچ دست داشتم',
      };
      expect(detectLowerLimbCaution(profile)).toBe(false);
    });

    test('returns false for notes without surgery/implant keywords', () => {
      const profile = {
        injuryAreas: [],
        injuryNotes: 'گاهی خستگی احساس می‌کنم',
      };
      expect(detectLowerLimbCaution(profile)).toBe(false);
    });

    test('returns false for healthy user without injuryAreas or notes', () => {
      expect(detectLowerLimbCaution({ injuryAreas: [], injuryNotes: '' })).toBe(false);
    });
  });
});
