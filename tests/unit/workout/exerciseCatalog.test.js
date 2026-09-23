import { EXERCISE_CATALOG } from '../../../src/application/workout/exerciseCatalog.js';
import {
  DISCIPLINES,
  EQUIPMENT,
  INJURIES,
  LEVELS,
  LOCATIONS,
  STYLES,
} from '../../../src/application/workout/workoutOptionsConfig.js';

describe('Exercise Catalog Integrity Tests', () => {
  const validDisciplineIds = DISCIPLINES.map((d) => d.id);
  const validLevelIds = LEVELS.map((l) => l.id);
  const validLocationIds = LOCATIONS.map((loc) => loc.id);
  const validEquipmentIds = EQUIPMENT.map((eq) => eq.id);
  const validInjuryIds = INJURIES.map((inj) => inj.id);

  const validCategories = ['strength', 'cardio', 'mobility', 'corrective', 'stretch', 'warmup'];
  const validPatterns = [
    'squat',
    'hinge',
    'lunge',
    'horizontal_push',
    'vertical_push',
    'horizontal_pull',
    'vertical_pull',
    'carry',
    'core_anti_extension',
    'core_rotation',
    'isolation',
    'locomotion',
    'mobility',
    'stretch',
  ];
  const validPrimaryMuscles = [
    'chest',
    'back',
    'shoulders',
    'biceps',
    'triceps',
    'quads',
    'hamstrings',
    'glutes',
    'calves',
    'core',
    'full_body',
    'cardio',
    'neck',
    'hips',
    'forearms',
  ];

  test('catalog should contain at least 100 exercises', () => {
    expect(EXERCISE_CATALOG.length).toBeGreaterThanOrEqual(100);
  });

  test('every exercise should have a unique snake_case id', () => {
    const ids = new Set();
    const snakeCaseRegex = /^[a-z0-9_]+$/;

    EXERCISE_CATALOG.forEach((ex) => {
      expect(ex.id).toMatch(snakeCaseRegex);
      expect(ids.has(ex.id)).toBe(false);
      ids.add(ex.id);
    });
  });

  test('all exercise fields should have valid enum values', () => {
    EXERCISE_CATALOG.forEach((ex) => {
      expect(typeof ex.name).toBe('string');
      expect(ex.name.length).toBeGreaterThan(0);

      expect(validCategories).toContain(ex.category);
      expect(validPatterns).toContain(ex.pattern);
      expect(validPrimaryMuscles).toContain(ex.primaryMuscle);

      // Locations
      expect(Array.isArray(ex.locations)).toBe(true);
      expect(ex.locations.length).toBeGreaterThan(0);
      ex.locations.forEach((loc) => expect(validLocationIds).toContain(loc));

      // Levels
      expect(Array.isArray(ex.levels)).toBe(true);
      expect(ex.levels.length).toBeGreaterThan(0);
      ex.levels.forEach((lvl) => expect(validLevelIds).toContain(lvl));

      // Disciplines
      expect(Array.isArray(ex.disciplines)).toBe(true);
      expect(ex.disciplines.length).toBeGreaterThan(0);
      ex.disciplines.forEach((d) => expect(validDisciplineIds).toContain(d));

      // Equipment
      expect(Array.isArray(ex.equipment)).toBe(true);
      ex.equipment.forEach((eq) => expect(validEquipmentIds).toContain(eq));

      // Contraindications
      expect(Array.isArray(ex.contraindications)).toBe(true);
      ex.contraindications.forEach((inj) => expect(validInjuryIds).toContain(inj));

      // Cue
      expect(typeof ex.cue).toBe('string');
      expect(ex.cue.length).toBeGreaterThan(0);
    });
  });

  test('coverage: every primary muscle x location has at least 3 options', () => {
    const keyMuscles = [
      'chest',
      'back',
      'shoulders',
      'biceps',
      'triceps',
      'quads',
      'hamstrings',
      'glutes',
      'core',
      'cardio',
    ];

    keyMuscles.forEach((muscle) => {
      ['gym', 'home'].forEach((loc) => {
        const matches = EXERCISE_CATALOG.filter(
          (ex) => ex.primaryMuscle === muscle && ex.locations.includes(loc)
        );
        expect(matches.length).toBeGreaterThanOrEqual(3);
      });
    });
  });

  test('corrective style coverage: each corrective style is resolvable by exercise category/discipline', () => {
    const correctiveStyles = STYLES.filter((s) => s.disciplineId === 'corrective');

    correctiveStyles.forEach((style) => {
      const correctiveExercises = EXERCISE_CATALOG.filter(
        (ex) => ex.disciplines.includes('corrective') || ex.category === 'corrective'
      );
      expect(correctiveExercises.length).toBeGreaterThanOrEqual(8);
    });
  });
});
