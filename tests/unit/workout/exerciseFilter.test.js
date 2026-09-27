import { jest } from '@jest/globals';
import prisma from '../../../src/infrastructure/database/prisma.js';
import { filterCatalog } from '../../../src/application/workout/exerciseFilter.js';

describe('Exercise Filter Unit Tests', () => {
  const mockCatalog = [
    {
      key: 'db_bench',
      name: 'پرس سینه دمبل',
      category: 'strength',
      pattern: 'horizontal_push',
      primaryMuscle: 'chest',
      equipment: ['dumbbell', 'bench'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate'],
      disciplines: ['bodybuilding'],
      contraindications: ['shoulder'],
    },
    {
      key: 'push_up',
      name: 'شنا سوئدی',
      category: 'strength',
      pattern: 'horizontal_push',
      primaryMuscle: 'chest',
      equipment: ['none'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['bodybuilding', 'fitness'],
      contraindications: ['wrist'],
    },
    {
      key: 'barbell_squat',
      name: 'اسکوات هالتر',
      category: 'strength',
      pattern: 'squat',
      primaryMuscle: 'quads',
      equipment: ['barbell'],
      locations: ['gym'],
      levels: ['intermediate', 'advanced'],
      disciplines: ['bodybuilding'],
      contraindications: ['knee', 'low_back_disc'],
    },
    {
      key: 'bird_dog',
      name: 'پرنده سگ',
      category: 'corrective',
      pattern: 'core_anti_extension',
      primaryMuscle: 'core',
      equipment: ['none'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['corrective'],
      contraindications: [],
    },
    {
      key: 'arm_circles',
      name: 'چرخش دست‌ها',
      category: 'warmup',
      pattern: 'mobility',
      primaryMuscle: 'shoulders',
      equipment: ['none'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['bodybuilding', 'fitness', 'cardio', 'flexibility', 'corrective'],
      contraindications: [],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(prisma.exercise, 'findMany').mockResolvedValue(mockCatalog);
  });

  test('should filter by discipline overlap', async () => {
    const result = await filterCatalog({
      disciplines: ['fitness'],
      level: 'beginner',
      location: 'home',
      equipment: [],
      injuries: [],
    });

    const ids = result.map((ex) => ex.id);
    expect(ids).toContain('push_up');
    expect(ids).toContain('bird_dog'); // corrective category is universal
    expect(ids).toContain('arm_circles'); // warmup category is universal
    expect(ids).not.toContain('db_bench'); // discipline is bodybuilding, not fitness
  });

  test('should filter by level', async () => {
    const result = await filterCatalog({
      disciplines: ['bodybuilding'],
      level: 'beginner',
      location: 'gym',
      equipment: ['barbell'],
      injuries: [],
    });

    const ids = result.map((ex) => ex.id);
    expect(ids).not.toContain('barbell_squat'); // level is intermediate/advanced
    expect(ids).toContain('db_bench');
  });

  test('should filter by location', async () => {
    const result = await filterCatalog({
      disciplines: ['bodybuilding'],
      level: 'intermediate',
      location: 'home',
      equipment: ['barbell', 'dumbbell', 'bench'],
      injuries: [],
    });

    const ids = result.map((ex) => ex.id);
    expect(ids).not.toContain('barbell_squat'); // gym location only
    expect(ids).toContain('db_bench');
  });

  test('should filter out exercises requiring unpossessed home equipment', async () => {
    const resultNoBench = await filterCatalog({
      disciplines: ['bodybuilding'],
      level: 'beginner',
      location: 'home',
      equipment: ['dumbbell'], // missing bench required by db_bench
      injuries: [],
    });

    expect(resultNoBench.map((ex) => ex.id)).not.toContain('db_bench');

    const resultWithBench = await filterCatalog({
      disciplines: ['bodybuilding'],
      level: 'beginner',
      location: 'home',
      equipment: ['dumbbell', 'bench'],
      injuries: [],
    });

    expect(resultWithBench.map((ex) => ex.id)).toContain('db_bench');
  });

  test('should exclude exercises contraindicated by user injuries', async () => {
    const resultWithShoulderInjury = await filterCatalog({
      disciplines: ['bodybuilding'],
      level: 'beginner',
      location: 'home',
      equipment: ['dumbbell', 'bench'],
      injuries: ['shoulder'],
    });

    const ids = resultWithShoulderInjury.map((ex) => ex.id);
    expect(ids).not.toContain('db_bench'); // contraindication shoulder
    expect(ids).toContain('push_up');
  });
});
