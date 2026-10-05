import { exercises, normalizeExercise, EXCLUDED_EXERCISE_KEYS } from '../../../prisma/seedExercises.js';
import { DISCIPLINES, LEVELS, LOCATIONS } from '../../../src/application/workout/workoutOptionsConfig.js';
import {
  LEVEL_HIERARCHY,
  ALWAYS_AVAILABLE_EQUIPMENT,
  WARMUP_CATEGORIES,
  COOLDOWN_CATEGORIES,
} from '../../../src/application/workout/exerciseFilter.js';

describe('Exercise Catalog Coverage and Consistency Tests (Phase B16)', () => {
  const activeNormalizedExercises = exercises
    .map(normalizeExercise)
    .filter((e) => e.isActive !== false && !EXCLUDED_EXERCISE_KEYS.has(e.key));

  const CANONICAL_DISCIPLINE_IDS = new Set(DISCIPLINES.map((d) => d.id));
  const CANONICAL_LEVEL_IDS = new Set(LEVELS.map((l) => l.id));
  const CANONICAL_LOCATION_IDS = new Set(LOCATIONS.map((l) => l.id));

  test('all normalized exercises belong strictly to the 5 canonical disciplines', () => {
    for (const ex of activeNormalizedExercises) {
      expect(Array.isArray(ex.disciplines)).toBe(true);
      expect(ex.disciplines.length).toBeGreaterThan(0);
      for (const d of ex.disciplines) {
        expect(CANONICAL_DISCIPLINE_IDS.has(d)).toBe(true);
      }
    }
  });

  test('all normalized exercises only contain allowed levels (beginner, intermediate, advanced)', () => {
    for (const ex of activeNormalizedExercises) {
      expect(Array.isArray(ex.levels)).toBe(true);
      expect(ex.levels.length).toBeGreaterThan(0);
      for (const l of ex.levels) {
        expect(CANONICAL_LEVEL_IDS.has(l)).toBe(true);
      }
    }
  });

  test('all normalized exercises only contain valid locations (gym, home)', () => {
    for (const ex of activeNormalizedExercises) {
      expect(Array.isArray(ex.locations)).toBe(true);
      expect(ex.locations.length).toBeGreaterThan(0);
      for (const loc of ex.locations) {
        expect(CANONICAL_LOCATION_IDS.has(loc)).toBe(true);
      }
    }
  });

  test.each(
    DISCIPLINES.flatMap((d) =>
      LEVELS.flatMap((lv) =>
        LOCATIONS.map((loc) => ({
          discipline: d.id,
          level: lv.id,
          location: loc.id,
        }))
      )
    )
  )(
    'combination $discipline x $level x $location yields sufficient main exercises even with none equipment',
    ({ discipline, level, location }) => {
      const userEquipment = ['none'];
      const userLevelRank = LEVEL_HIERARCHY[level] ?? 1;

      const pool = activeNormalizedExercises.filter((exercise) => {
        const isUniversalWarmup = WARMUP_CATEGORIES.has(exercise.category);
        const isUniversalCooldown = COOLDOWN_CATEGORIES.has(exercise.category);

        if (!isUniversalWarmup && !isUniversalCooldown && !exercise.disciplines.includes(discipline)) {
          return false;
        }

        if (exercise.levels && exercise.levels.length > 0) {
          const minExerciseLevel = Math.min(...exercise.levels.map((l) => LEVEL_HIERARCHY[l] ?? 1));
          if (minExerciseLevel > userLevelRank) return false;
        }

        if (exercise.locations && exercise.locations.length > 0 && !exercise.locations.includes(location)) {
          return false;
        }

        if (location === 'home') {
          const req = (exercise.equipment || []).filter((eq) => !ALWAYS_AVAILABLE_EQUIPMENT.has(eq));
          if (req.length > 0 && !req.some((eq) => userEquipment.includes(eq))) {
            return false;
          }
        }

        return true;
      });

      const mainExercises = pool.filter(
        (e) => !WARMUP_CATEGORIES.has(e.category) && !COOLDOWN_CATEGORIES.has(e.category)
      );

      // EmptyExercisePool must be the exception, not the norm: every cell has at least 8 main exercises
      expect(mainExercises.length).toBeGreaterThanOrEqual(8);
      expect(pool.length).toBeGreaterThanOrEqual(20);
    }
  );

  test('user-reachable combo cardio + home + none produces an abundant pool', () => {
    const userEquipment = ['none'];
    const userLevelRank = LEVEL_HIERARCHY['beginner'];

    const pool = activeNormalizedExercises.filter((exercise) => {
      const isUniversalWarmup = WARMUP_CATEGORIES.has(exercise.category);
      const isUniversalCooldown = COOLDOWN_CATEGORIES.has(exercise.category);

      if (!isUniversalWarmup && !isUniversalCooldown && !exercise.disciplines.includes('cardio')) {
        return false;
      }

      if (exercise.levels && exercise.levels.length > 0) {
        const minExerciseLevel = Math.min(...exercise.levels.map((l) => LEVEL_HIERARCHY[l] ?? 1));
        if (minExerciseLevel > userLevelRank) return false;
      }

      if (exercise.locations && !exercise.locations.includes('home')) {
        return false;
      }

      const req = (exercise.equipment || []).filter((eq) => !ALWAYS_AVAILABLE_EQUIPMENT.has(eq));
      if (req.length > 0 && !req.some((eq) => userEquipment.includes(eq))) {
        return false;
      }

      return true;
    });

    const mainExercises = pool.filter(
      (e) => !WARMUP_CATEGORIES.has(e.category) && !COOLDOWN_CATEGORIES.has(e.category)
    );

    expect(mainExercises.length).toBeGreaterThanOrEqual(10);
  });
});
