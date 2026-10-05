import { WorkoutOptionsService } from '../../../src/application/workout/WorkoutOptionsService.js';

describe('WorkoutOptionsService Unit Tests', () => {
  let service;

  beforeEach(() => {
    service = new WorkoutOptionsService();
  });

  test('getOptions should return all workout option groups with isAvailable: true', () => {
    const options = service.getOptions();

    expect(options).toHaveProperty('disciplines');
    expect(options).toHaveProperty('styles');
    expect(options).toHaveProperty('goals');
    expect(options).toHaveProperty('levels');
    expect(options).toHaveProperty('sessionMinutes');
    expect(options).toHaveProperty('locations');
    expect(options).toHaveProperty('equipment');
    expect(options).toHaveProperty('injuries');
    expect(options.maxDisciplines).toBe(2);
    expect(options.minDaysPerWeek).toBe(2);
    expect(options.maxDaysPerWeek).toBe(6);

    options.disciplines.forEach((d) => {
      expect(d.isAvailable).toBe(true);
      expect(d).toHaveProperty('id');
      expect(d).toHaveProperty('label');
      expect(d).toHaveProperty('description');
    });

    options.styles.forEach((s) => {
      expect(s.isAvailable).toBe(true);
      expect(s).toHaveProperty('disciplineId');
      expect(s).toHaveProperty('minDays');
      expect(s).toHaveProperty('maxDays');
      expect(s).toHaveProperty('recommendedDays');
      expect(Number.isInteger(s.recommendedDays)).toBe(true);
      expect(Array.isArray(s.levels)).toBe(true);
      expect(s.minDays).toBeGreaterThanOrEqual(options.minDaysPerWeek);
      expect(s.recommendedDays).toBeGreaterThanOrEqual(s.minDays);
      expect(s.maxDays).toBeGreaterThanOrEqual(s.recommendedDays);
      expect(s.maxDays).toBeLessThanOrEqual(options.maxDaysPerWeek);
    });

    options.goals.forEach((g) => {
      expect(g.isAvailable).toBe(true);
      expect(Array.isArray(g.compatibleDisciplines)).toBe(true);
    });

    options.injuries.forEach((inj) => {
      expect(inj.isAvailable).toBe(true);
      expect(typeof inj.requiresReferral).toBe('boolean');
    });
  });

  test('lookup helpers should return matching option or null', () => {
    expect(service.getDisciplineById('bodybuilding')).not.toBeNull();
    expect(service.getDisciplineById('non_existing')).toBeNull();

    expect(service.getStyleById('full_body')).not.toBeNull();
    expect(service.getGoalById('muscle_gain')).not.toBeNull();
    expect(service.getLevelById('beginner')).not.toBeNull();
    expect(service.getInjuryById('low_back_disc')).not.toBeNull();
  });
});
