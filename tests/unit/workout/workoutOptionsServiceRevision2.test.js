import { WorkoutOptionsService } from '../../../src/application/workout/WorkoutOptionsService.js';

describe('WorkoutOptionsService — Revision 2 contract', () => {
  let service;

  beforeEach(() => {
    service = new WorkoutOptionsService();
  });

  describe('Revision 2: injuryAreas and medicalConditions are separate arrays', () => {
    test('getOptions should return separate injuryAreas and medicalConditions arrays', () => {
      const options = service.getOptions();

      expect(Array.isArray(options.injuryAreas)).toBe(true);
      expect(Array.isArray(options.medicalConditions)).toBe(true);
      expect(options.injuryAreas.length).toBeGreaterThan(0);
      expect(options.medicalConditions.length).toBeGreaterThan(0);
    });

    test('injuryAreas should not contain medical-condition ids', () => {
      const { injuryAreas } = service.getOptions();
      const medicalIds = ['heart_condition', 'hypertension', 'pregnancy', 'recent_surgery'];

      injuryAreas.forEach((area) => {
        expect(medicalIds).not.toContain(area.id);
      });
    });

    test('medicalConditions should not contain body-region ids', () => {
      const { medicalConditions } = service.getOptions();
      const bodyRegionIds = [
        'low_back_disc', 'low_back_pain', 'neck_disc', 'knee',
        'shoulder', 'elbow', 'wrist', 'ankle', 'hip',
      ];

      medicalConditions.forEach((cond) => {
        expect(bodyRegionIds).not.toContain(cond.id);
      });
    });

    test('referral-required conditions should have requiresReferral: true', () => {
      const { medicalConditions } = service.getOptions();
      const referralIds = ['heart_condition', 'pregnancy', 'recent_surgery'];

      referralIds.forEach((rid) => {
        const found = medicalConditions.find((c) => c.id === rid);
        expect(found).toBeDefined();
        expect(found.requiresReferral).toBe(true);
      });
    });

    test('hypertension should have requiresReferral: false', () => {
      const { medicalConditions } = service.getOptions();
      const hypertension = medicalConditions.find((c) => c.id === 'hypertension');
      expect(hypertension).toBeDefined();
      expect(hypertension.requiresReferral).toBe(false);
    });

    test('getMedicalConditionById and getInjuryAreaById should resolve correctly', () => {
      expect(service.getMedicalConditionById('heart_condition')).not.toBeNull();
      expect(service.getInjuryAreaById('knee')).not.toBeNull();

      // Cross: getInjuryAreaById should NOT find medical condition ids
      expect(service.getInjuryAreaById('heart_condition')).toBeNull();
      // Cross: getMedicalConditionById should NOT find body-region ids
      expect(service.getMedicalConditionById('knee')).toBeNull();
    });
  });

  describe('Revision 2: level descriptions', () => {
    test('each level should have both label and description', () => {
      const { levels } = service.getOptions();

      expect(levels.length).toBe(4);
      levels.forEach((lvl) => {
        expect(lvl).toHaveProperty('id');
        expect(typeof lvl.label).toBe('string');
        expect(lvl.label.length).toBeGreaterThan(0);
        expect(typeof lvl.description).toBe('string');
        expect(lvl.description.length).toBeGreaterThan(0);
      });
    });

    test('level labels should be short names only (مبتدی / متوسط / پیشرفته / حرفه‌ای)', () => {
      const { levels } = service.getOptions();
      const labelMap = Object.fromEntries(levels.map((l) => [l.id, l.label]));

      expect(labelMap.beginner).toBe('مبتدی');
      expect(labelMap.intermediate).toBe('متوسط');
      expect(labelMap.advanced).toBe('پیشرفته');
      expect(labelMap.elite).toBe('حرفه‌ای');
    });

    test('level descriptions should contain experience-duration context', () => {
      const { levels } = service.getOptions();
      const beginner = levels.find((l) => l.id === 'beginner');
      const intermediate = levels.find((l) => l.id === 'intermediate');
      const advanced = levels.find((l) => l.id === 'advanced');

      // Descriptions should contain time references (ماه / سال)
      expect(beginner.description).toMatch(/ماه|سال/);
      expect(intermediate.description).toMatch(/ماه|سال/);
      expect(advanced.description).toMatch(/سال/);
    });
  });

  describe('Revision 2: session minutes bounds', () => {
    test('should expose minSessionMinutes and maxSessionMinutes', () => {
      const options = service.getOptions();

      expect(options.minSessionMinutes).toBe(10);
      expect(options.maxSessionMinutes).toBe(180);
    });

    test('sessionMinutes chip list should be a subset of min–max range', () => {
      const { sessionMinutes, minSessionMinutes, maxSessionMinutes } = service.getOptions();

      sessionMinutes.forEach((minutes) => {
        expect(minutes).toBeGreaterThanOrEqual(minSessionMinutes);
        expect(minutes).toBeLessThanOrEqual(maxSessionMinutes);
      });
    });
  });

  describe('Revision 2: bodybuilding + fitness allowed together', () => {
    test('both bodybuilding and fitness should be in disciplines list', () => {
      const { disciplines } = service.getOptions();
      const ids = disciplines.map((d) => d.id);

      expect(ids).toContain('bodybuilding');
      expect(ids).toContain('fitness');
    });

    test('there should be no mutual exclusion rule for bodybuilding + fitness', () => {
      // No explicit test code needed in service — this is validated at profile save level.
      // However, getDisciplineById should return valid configs for both.
      expect(service.getDisciplineById('bodybuilding')).not.toBeNull();
      expect(service.getDisciplineById('fitness')).not.toBeNull();
    });
  });
});
