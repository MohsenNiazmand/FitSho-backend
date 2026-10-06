import { jest } from '@jest/globals';
import prisma from '../../../src/infrastructure/database/prisma.js';
import {
  filterCatalog,
  INJURY_ALIASES,
  ALWAYS_AVAILABLE_EQUIPMENT,
  WARMUP_CATEGORIES,
  COOLDOWN_CATEGORIES,
} from '../../../src/application/workout/exerciseFilter.js';
import { EmptyExercisePoolError } from '../../../src/domain/errors/AppError.js';

describe('exerciseFilter - Comprehensive Acceptance & Unit Tests', () => {
  const mockCatalog = [
    // 1. Mobility (universal warmup)
    {
      key: 'arm_circles',
      name: 'چرخش دست‌ها',
      category: 'mobility',
      pattern: 'push',
      primaryMuscle: 'shoulders',
      secondaryMuscles: ['arms'],
      equipment: ['bodyweight'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['fitness'],
      contraindications: [],
    },
    // 2. Flexibility (cooldown)
    {
      key: 'hamstring_stretch',
      name: 'کشش همسترینگ',
      category: 'flexibility',
      pattern: 'hinge',
      primaryMuscle: 'legs',
      secondaryMuscles: [],
      equipment: ['bodyweight'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['flexibility', 'fitness'],
      contraindications: [],
    },
    // 3. Balance (belongs to mains!)
    {
      key: 'single_leg_balance',
      name: 'تعادل تک پا',
      category: 'balance',
      pattern: 'squat',
      primaryMuscle: 'legs',
      secondaryMuscles: ['core'],
      equipment: ['bodyweight'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['flexibility', 'corrective'],
      contraindications: ['ankle'],
    },
    // 4. Strength with alternative equipment (dumbbell OR kettlebell)
    {
      key: 'goblet_squat',
      name: 'اسکات گابلت',
      category: 'strength',
      pattern: 'squat',
      primaryMuscle: 'legs',
      secondaryMuscles: ['glutes', 'core'],
      equipment: ['dumbbell', 'kettlebell'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['bodybuilding', 'fitness'],
      contraindications: ['knee'],
    },
    // 5. Strength with barbell (gym only)
    {
      key: 'barbell_deadlift',
      name: 'ددلیفت هالتر',
      category: 'strength',
      pattern: 'hinge',
      primaryMuscle: 'back',
      secondaryMuscles: ['legs', 'glutes'],
      equipment: ['barbell'],
      locations: ['gym'],
      levels: ['intermediate', 'advanced'],
      disciplines: ['bodybuilding'],
      contraindications: ['lower_back'],
    },
    // 6. Bodyweight strength for home (none/bodyweight)
    {
      key: 'push_up',
      name: 'شنا سوئدی',
      category: 'strength',
      pattern: 'push',
      primaryMuscle: 'chest',
      secondaryMuscles: ['shoulders', 'arms'],
      equipment: ['bodyweight'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate', 'advanced'],
      disciplines: ['bodybuilding', 'fitness'],
      contraindications: ['wrist', 'shoulder'],
    },
    // 7. Corrective exercise
    {
      key: 'scapular_retraction',
      name: 'جمع کردن کتف',
      category: 'strength',
      pattern: 'pull',
      primaryMuscle: 'back',
      secondaryMuscles: [],
      equipment: ['resistance_band'],
      locations: ['gym', 'home'],
      levels: ['beginner', 'intermediate'],
      disciplines: ['corrective'],
      contraindications: [],
    },
    // 8. Skill movement with advanced only (former elite-only)
    {
      key: 'muscle_up',
      name: 'ماسل آپ',
      category: 'strength',
      pattern: 'pull',
      primaryMuscle: 'back',
      secondaryMuscles: ['arms', 'chest'],
      equipment: ['bodyweight'],
      locations: ['gym', 'home'],
      levels: ['advanced'],
      disciplines: ['fitness'],
      contraindications: [],
    },
  ];

  describe('Unit Rules & In-Memory Filters', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      jest.spyOn(prisma.exercise, 'findMany').mockResolvedValue(mockCatalog);
    });

    test('Point 1 & 2: Role-based bucketing keeps balance in mains and ensures flexibility users have mains', async () => {
      const result = await filterCatalog({
        disciplines: ['flexibility'],
        level: 'beginner',
        location: 'home',
        equipment: [],
      });

      const keys = result.map((e) => e.id);
      // mobility goes to warmups (passes universally)
      expect(keys).toContain('arm_circles');
      // flexibility goes to cooldowns
      expect(keys).toContain('hamstring_stretch');
      // balance is in mains! flexibility user MUST have mains
      expect(keys).toContain('single_leg_balance');
    });

    test('Point 3: Equipment "OR" logic allows exercise when user has at least one of the alternatives', async () => {
      // User has only dumbbell
      const withDumbbell = await filterCatalog({
        disciplines: ['fitness'],
        level: 'beginner',
        location: 'home',
        equipment: ['dumbbell'],
      });
      expect(withDumbbell.map((e) => e.id)).toContain('goblet_squat');

      // User has only kettlebell
      const withKettlebell = await filterCatalog({
        disciplines: ['fitness'],
        level: 'beginner',
        location: 'home',
        equipment: ['kettlebell'],
      });
      expect(withKettlebell.map((e) => e.id)).toContain('goblet_squat');

      // User has neither (empty equipment array) -> goblet_squat should be excluded
      const withoutWeights = await filterCatalog({
        disciplines: ['fitness'],
        level: 'beginner',
        location: 'home',
        equipment: [],
      });
      expect(withoutWeights.map((e) => e.id)).not.toContain('goblet_squat');
      // But bodyweight movements should still be available!
      expect(withoutWeights.map((e) => e.id)).toContain('push_up');
    });

    test('Point 4: Injury Aliases correctly filter lower_back when low_back_disc is reported', async () => {
      const result = await filterCatalog({
        disciplines: ['bodybuilding'],
        level: 'intermediate',
        location: 'gym',
        equipment: ['barbell'],
        injuryAreas: ['low_back_disc'],
      });

      const keys = result.map((e) => e.id);
      expect(keys).not.toContain('barbell_deadlift'); // contraindication: lower_back
    });

    test('Phase B13: Advanced level user receives advanced-only exercises (former elite-only)', async () => {
      const advancedResult = await filterCatalog({
        disciplines: ['fitness'],
        level: 'advanced',
        location: 'home',
        equipment: [],
      });
      const advancedKeys = advancedResult.map((e) => e.id);
      expect(advancedKeys).toContain('muscle_up');

      const intermediateResult = await filterCatalog({
        disciplines: ['fitness'],
        level: 'intermediate',
        location: 'home',
        equipment: [],
      });
      const intermediateKeys = intermediateResult.map((e) => e.id);
      expect(intermediateKeys).not.toContain('muscle_up');
    });

    test('Point 7: EmptyExercisePoolError (422) is thrown when pool is empty', async () => {
      // Mock findMany to return nothing
      jest.spyOn(prisma.exercise, 'findMany').mockResolvedValue([]);

      await expect(
        filterCatalog({
          disciplines: ['bodybuilding'],
          level: 'beginner',
          location: 'home',
          equipment: [],
        })
      ).rejects.toThrow(EmptyExercisePoolError);
    });
  });

  describe('Point 8: Real Database Numerical Acceptance Criteria', () => {
    // Unmock prisma.exercise.findMany to test against real database seeded with 700+ exercises
    beforeEach(() => {
      jest.restoreAllMocks();
    });

    const allDisciplines = ['bodybuilding', 'fitness', 'corrective', 'cardio', 'flexibility'];
    const allLocations = ['gym', 'home'];

    test('All 10 combinations of (5 disciplines x 2 locations) yield non-empty exercise pools with mains', async () => {
      for (const discipline of allDisciplines) {
        for (const location of allLocations) {
          const equipment = location === 'gym' ? [] : ['dumbbell', 'resistance_band', 'mat'];
          const result = await filterCatalog({
            disciplines: [discipline],
            level: 'intermediate',
            location,
            equipment,
          });

          expect(result.length).toBeGreaterThanOrEqual(5);

          // Verify mains are present
          const mains = result.filter(
            (e) => !WARMUP_CATEGORIES.has(e.category) && !COOLDOWN_CATEGORIES.has(e.category)
          );
          expect(mains.length).toBeGreaterThanOrEqual(1);
        }
      }
    });

    test('Home user with zero equipment receives >= 20 bodyweight exercises', async () => {
      const result = await filterCatalog({
        disciplines: ['fitness'],
        level: 'intermediate',
        location: 'home',
        equipment: [],
      });

      expect(result.length).toBeGreaterThanOrEqual(20);
    });

    test('User with low_back_disc receives 0 exercises with lower_back contraindication', async () => {
      const result = await filterCatalog({
        disciplines: ['bodybuilding'],
        level: 'intermediate',
        location: 'gym',
        injuryAreas: ['low_back_disc'],
      });

      // Verify none of the returned exercises has lower_back in DB contraindications
      const keys = result.map((e) => e.id);
      const dbRecords = await prisma.exercise.findMany({
        where: { key: { in: keys } },
        select: { key: true, contraindications: true },
      });

      for (const rec of dbRecords) {
        expect(rec.contraindications).not.toContain('lower_back');
      }
    });

    test('Home user with only dumbbells receives exercises with alternative equipment (e.g. goblet_squat)', async () => {
      const result = await filterCatalog({
        disciplines: ['fitness'],
        level: 'intermediate',
        location: 'home',
        equipment: ['dumbbell'],
      });

      const keys = result.map((e) => e.id);
      // romanian_deadlift has equipment: ['barbell', 'dumbbell']
      // With OR logic, dumbbell user can do romanian_deadlift!
      expect(keys).toContain('romanian_deadlift');
    });

    test('Advanced bodybuilding user receives beginner/intermediate baseline exercises and non-empty cooldowns', async () => {
      const result = await filterCatalog({
        disciplines: ['bodybuilding'],
        level: 'advanced',
        location: 'gym',
        equipment: [],
      });

      const cooldowns = result.filter((e) => COOLDOWN_CATEGORIES.has(e.category));
      expect(cooldowns.length).toBeGreaterThanOrEqual(10);

      const keys = result.map((e) => e.id);
      // dumbbell_fly has levels: ['beginner', 'intermediate']
      // Advanced user must be able to perform it
      expect(keys).toContain('dumbbell_fly');
    });
  });

  describe('Phase W0 - Code-level Safety Layer & Caution Mode Acceptance Criteria', () => {
    beforeEach(() => {
      jest.restoreAllMocks();
    });

    test('Knee+hip profile never gets high-impact movements, but keeps low-impact cardio and mobility', async () => {
      const result = await filterCatalog({
        disciplines: ['fitness', 'cardio'],
        level: 'beginner',
        location: 'gym',
        injuryAreas: ['knee', 'hip'],
      });

      expect(result.cautionMode).toBe(true);
      const keys = result.map((e) => e.id);

      // High-impact or under-tagged movements must NEVER appear
      expect(keys).not.toContain('standard_mountain_climbers');
      expect(keys).not.toContain('crossbody_mountain_climbers');
      expect(keys).not.toContain('shadow_boxing');
      expect(keys).not.toContain('jump_squat');
      expect(keys).not.toContain('burpees');
      expect(keys).not.toContain('high_knees');
      expect(keys).not.toContain('jump_rope');

      // Low-impact cardio and mobility must remain available
      expect(keys).toContain('brisk_walking');
      expect(keys).toContain('elliptical_trainer');
      expect(keys).toContain('stationary_cycling_rom');
    });

    test('Free-text notes with surgery and lower-limb keywords trigger caution mode even with empty injuryAreas', async () => {
      const resultWithSurgery = await filterCatalog({
        disciplines: ['fitness'],
        level: 'beginner',
        location: 'home',
        injuryAreas: [],
        injuryNotes: 'توی ران و ساق پا پلاتین بوده جراحی کردم',
      });

      expect(resultWithSurgery.cautionMode).toBe(true);
      const keysWithSurgery = resultWithSurgery.map((e) => e.id);
      expect(keysWithSurgery).not.toContain('standard_mountain_climbers');
      expect(keysWithSurgery).not.toContain('burpees');

      const resultWithoutInjury = await filterCatalog({
        disciplines: ['fitness'],
        level: 'beginner',
        location: 'home',
        injuryAreas: [],
        injuryNotes: 'خواب کافی ندارم و کمی خسته‌ام',
      });

      expect(resultWithoutInjury.cautionMode).toBe(false);
    });

    test('A user without injuries keeps the full pool (regression)', async () => {
      const healthyResult = await filterCatalog({
        disciplines: ['fitness'],
        level: 'intermediate',
        location: 'gym',
        injuryAreas: [],
      });

      expect(healthyResult.cautionMode).toBe(false);
      const keys = healthyResult.map((e) => e.id);
      // High-impact movements should still be present for healthy users
      expect(keys).toContain('standard_mountain_climbers');
      expect(keys).toContain('shadow_boxing');
    });
  });
});


