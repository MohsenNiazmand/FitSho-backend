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
    const primaryMuscles = [...new Set(EXERCISE_CATALOG.map((ex) => ex.primaryMuscle))];

    primaryMuscles.forEach((muscle) => {
      ['gym', 'home'].forEach((loc) => {
        const matches = EXERCISE_CATALOG.filter(
          (ex) => ex.primaryMuscle === muscle && ex.locations.includes(loc)
        );
        expect(matches.length).toBeGreaterThanOrEqual(3);
      });
    });
  });

  test('every corrective style has eight targeted exercises and dedicated anchors', () => {
    const correctiveStyleCoverage = {
      low_back_disc: {
        muscles: ['back', 'core', 'glutes', 'hips'],
        anchors: ['mcgill_curl_up', 'bird_dog'],
      },
      knee_care: {
        muscles: ['quads', 'hamstrings', 'calves', 'glutes'],
        anchors: ['terminal_knee_extension', 'straight_leg_raise'],
      },
      shoulder_care: {
        muscles: ['shoulders', 'back', 'chest'],
        anchors: ['band_external_rotation', 'wall_angel'],
      },
      neck_posture: {
        muscles: ['neck', 'shoulders', 'back'],
        anchors: ['chin_tuck'],
      },
      kyphosis_lordosis: {
        muscles: ['back', 'core', 'hips'],
        anchors: ['thoracic_rotation', 'prone_cobra'],
      },
      flat_feet: {
        muscles: ['calves', 'hips'],
        anchors: ['short_foot', 'toe_yoga'],
      },
    };
    const correctiveStyles = STYLES.filter((style) => style.disciplineId === 'corrective');

    correctiveStyles.forEach((style) => {
      const coverage = correctiveStyleCoverage[style.id];
      expect(coverage).toBeDefined();

      const targetedExercises = EXERCISE_CATALOG.filter(
        (exercise) =>
          ['corrective', 'mobility', 'stretch', 'warmup'].includes(exercise.category) &&
          coverage.muscles.includes(exercise.primaryMuscle)
      );
      expect(targetedExercises.length).toBeGreaterThanOrEqual(8);

      coverage.anchors.forEach((exerciseId) => {
        const exercise = EXERCISE_CATALOG.find((item) => item.id === exerciseId);
        expect(exercise).toBeDefined();
        expect(exercise.category).toBe('corrective');
      });
    });
  });
});
