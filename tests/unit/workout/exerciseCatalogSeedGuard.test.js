import { exercises } from '../../../prisma/seedExercises.js';

describe('Exercise Seed Data Guard Tests', () => {
  const ALLOWED_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);

  test('every exercise in seed data must only contain allowed levels (beginner, intermediate, advanced)', () => {
    const invalidExercises = [];

    for (const ex of exercises) {
      if (!Array.isArray(ex.levels) || ex.levels.length === 0) {
        invalidExercises.push({ key: ex.key, issue: 'missing or empty levels' });
        continue;
      }
      for (const level of ex.levels) {
        if (!ALLOWED_LEVELS.has(level)) {
          invalidExercises.push({ key: ex.key, invalidLevel: level });
        }
      }
    }

    expect(invalidExercises).toEqual([]);
  });

  test('no exercise in seed data contains the elite level', () => {
    const eliteExercises = exercises.filter((ex) =>
      Array.isArray(ex.levels) && ex.levels.includes('elite')
    );

    expect(eliteExercises).toHaveLength(0);
  });
});
