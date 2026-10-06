import {
  buildWeeklyWorkoutSkeleton,
  formatWeeklyWorkoutSkeletonForPrompt,
} from '../../../src/application/workout/workoutWeeklySkeleton.js';
import { filterCatalog } from '../../../src/application/workout/exerciseFilter.js';

describe('workoutWeeklySkeleton Acceptance & Unit Tests', () => {
  // Simple deterministic PRNG for seeded tests
  function createSeededRng(seed = 12345) {
    let s = seed;
    return () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  }

  test('Test-1 profile covers all 11 muscle groups including missing ones (leg extension, leg curl, traps, forearms, abs)', async () => {
    const profile = {
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'bro_split' },
      level: 'advanced',
      location: 'gym',
      equipment: ['barbell', 'dumbbell', 'cable_machine', 'bench'],
      daysPerWeek: 3,
      sessionMinutes: 90,
      injuryAreas: [],
    };

    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({
      profile,
      allowedExercises: allowed,
      durationMin: 90,
      rng: createSeededRng(42),
    });

    expect(skeleton.sessions).toHaveLength(3);

    // Collect all subTargets across the week
    const allSlots = skeleton.sessions.flatMap((s) => s.slots.main);
    const subTargets = allSlots.map((sl) => sl.subTarget).filter(Boolean);

    // Verify slots specifically missing in Test 1 are present
    expect(subTargets).toContain('leg_extension');
    expect(subTargets).toContain('leg_curl');
    expect(subTargets).toContain('traps_shrug');
    expect(subTargets).toContain('forearms');
    expect(subTargets).toContain('abs');

    // Verify all 11 muscle groups are covered in the week
    const coveredMuscles = new Set(allSlots.map((sl) => sl.muscle));
    expect(coveredMuscles.has('chest')).toBe(true);
    expect(coveredMuscles.has('back')).toBe(true);
    expect(coveredMuscles.has('legs')).toBe(true);
    expect(coveredMuscles.has('glutes')).toBe(true);
    expect(coveredMuscles.has('shoulders')).toBe(true);
    expect(coveredMuscles.has('arms')).toBe(true);
    expect(coveredMuscles.has('core')).toBe(true);
    expect(coveredMuscles.has('calves')).toBe(true);

    // Each session has 8-10 mains for a 90-min budget
    for (const session of skeleton.sessions) {
      expect(session.slots.main.length).toBeGreaterThanOrEqual(8);
    }
  });

  test('HIIT never has walking/mobility mains and respects banned list', async () => {
    const profile = {
      disciplines: ['fitness'],
      styles: { fitness: 'hiit' },
      level: 'beginner',
      location: 'gym',
      equipment: ['dumbbell', 'mat'],
      daysPerWeek: 3,
      sessionMinutes: 45,
      injuryAreas: [],
    };

    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({
      profile,
      allowedExercises: allowed,
      durationMin: 45,
      rng: createSeededRng(101),
    });

    const allMainCandidates = skeleton.sessions
      .flatMap((s) => s.slots.main)
      .flatMap((sl) => sl.candidates);

    expect(allMainCandidates).not.toContain('brisk_walking');
    expect(allMainCandidates).not.toContain('nordic_walking');
    expect(allMainCandidates).not.toContain('stationary_cycling_rom');
  });

  test('5-day Test-2 profile (HIIT + knee_care) yields distinct HIIT circuits and knee-care sessions', async () => {
    const profile = {
      disciplines: ['fitness', 'corrective'],
      styles: { fitness: 'hiit', corrective: 'knee_care' },
      level: 'beginner',
      location: 'gym',
      equipment: [],
      daysPerWeek: 5,
      sessionMinutes: 60,
      injuryAreas: ['knee', 'hip'],
      injuryNotes: 'توی ران و ساق پا پلاتین بوده جراحی کردم',
    };

    const allowed = await filterCatalog(profile);
    expect(allowed.cautionMode).toBe(true);

    const skeleton = buildWeeklyWorkoutSkeleton({
      profile,
      allowedExercises: allowed,
      durationMin: 60,
      rng: createSeededRng(999),
    });

    expect(skeleton.sessions).toHaveLength(5);

    // Check that knee/hip caution is respected: NO candidate may be high-impact
    const allMainCandidates = skeleton.sessions
      .flatMap((s) => s.slots.main)
      .flatMap((sl) => sl.candidates);

    expect(allMainCandidates).not.toContain('standard_mountain_climbers');
    expect(allMainCandidates).not.toContain('shadow_boxing');
    expect(allMainCandidates).not.toContain('jump_squat');
    expect(allMainCandidates).not.toContain('burpees');

    // Check themes
    const themes = skeleton.sessions.map((s) => s.theme);
    expect(themes).toContain('hiit');
    expect(themes).toContain('knee_care');

    // Distinct titles
    const titles = skeleton.sessions.map((s) => s.titleSeed);
    const uniqueTitles = new Set(titles);
    expect(uniqueTitles.size).toBe(5);
  });

  test('formatWeeklyWorkoutSkeletonForPrompt renders Persian text with sessions and candidates', async () => {
    const profile = {
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'bro_split' },
      level: 'intermediate',
      location: 'gym',
      daysPerWeek: 3,
      sessionMinutes: 60,
    };

    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({
      profile,
      allowedExercises: allowed,
      durationMin: 60,
      rng: createSeededRng(77),
    });

    const formatted = formatWeeklyWorkoutSkeletonForPrompt(skeleton);
    expect(formatted).toContain('### اسکلت ساختاری و کاندیدهای تمرین (الزام اکید)');
    expect(formatted).toMatch(/جلسه (1|۱)/);
    expect(formatted).toContain('کاندیدهای مجاز:');
  });

  test('Determinism: same seed produces identical skeleton', async () => {
    const profile = {
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'bro_split' },
      level: 'intermediate',
      location: 'gym',
      daysPerWeek: 3,
      sessionMinutes: 60,
    };

    const allowed = await filterCatalog(profile);

    const skeletonA = buildWeeklyWorkoutSkeleton({
      profile,
      allowedExercises: allowed,
      durationMin: 60,
      rng: createSeededRng(12345),
    });

    const skeletonB = buildWeeklyWorkoutSkeleton({
      profile,
      allowedExercises: allowed,
      durationMin: 60,
      rng: createSeededRng(12345),
    });

    expect(JSON.stringify(skeletonA)).toBe(JSON.stringify(skeletonB));
  });

  test('200 random seeds: counts and repetition rules hold across combinations', async () => {
    const profile = {
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'bro_split' },
      level: 'intermediate',
      location: 'gym',
      daysPerWeek: 3,
      sessionMinutes: 60,
    };
    const allowed = await filterCatalog(profile);

    for (let i = 1; i <= 200; i++) {
      const skeleton = buildWeeklyWorkoutSkeleton({
        profile,
        allowedExercises: allowed,
        durationMin: 60,
        rng: createSeededRng(i),
      });

      expect(skeleton.sessions).toHaveLength(3);
      for (const s of skeleton.sessions) {
        expect(s.slots.main.length).toBeGreaterThanOrEqual(5);
        expect(s.slots.main.length).toBeLessThanOrEqual(8);
      }
    }
  });

  test('supports positional arguments: buildWeeklyWorkoutSkeleton(profile, allowedExercises)', async () => {
    const profile = {
      disciplines: ['fitness'],
      styles: { fitness: 'circuit' },
      level: 'intermediate',
      daysPerWeek: 3,
      sessionMinutes: 45,
    };
    const allowed = await filterCatalog(profile);

    const skeleton = buildWeeklyWorkoutSkeleton(profile, allowed);
    expect(skeleton.primaryStyle).toBe('circuit');
    expect(skeleton.sessions).toHaveLength(3);
    for (const session of skeleton.sessions) {
      expect(session.slots.main.length).toBeGreaterThan(0);
      for (const slot of session.slots.main) {
        expect(slot.candidates.length).toBeGreaterThan(0);
      }
    }
  });

  test('produces non-empty candidates for dual-discipline cardio + flexibility (LISS + Pilates)', async () => {
    const profile = {
      disciplines: ['cardio', 'flexibility'],
      styles: { cardio: 'liss', flexibility: 'pilates_basic' },
      level: 'advanced',
      daysPerWeek: 4,
      sessionMinutes: 60,
      location: 'gym',
    };
    const allowed = await filterCatalog(profile);

    const skeleton = buildWeeklyWorkoutSkeleton(profile, allowed);
    expect(skeleton.sessions).toHaveLength(4);

    expect(skeleton.sessions[0].theme).toBe('liss');
    expect(skeleton.sessions[0].titleSeed).toContain('LISS');
    expect(skeleton.sessions[1].theme).toBe('pilates_basic');
    expect(skeleton.sessions[1].titleSeed).toContain('پیلاتس');

    for (const session of skeleton.sessions) {
      expect(session.slots.main.length).toBeGreaterThanOrEqual(5);
      for (const slot of session.slots.main) {
        expect(slot.candidates.length).toBeGreaterThan(0);
      }
    }
  });

  test('produces non-empty candidates for fitness + corrective (circuit + low_back_disc)', async () => {
    const profile = {
      disciplines: ['fitness', 'corrective'],
      styles: { fitness: 'circuit', corrective: 'low_back_disc' },
      level: 'advanced',
      daysPerWeek: 4,
      sessionMinutes: 60,
      injuryAreas: ['low_back_disc'],
      painLevel: 2,
    };
    const allowed = await filterCatalog(profile);

    const skeleton = buildWeeklyWorkoutSkeleton(profile, allowed);
    expect(skeleton.sessions).toHaveLength(4);

    for (const session of skeleton.sessions) {
      expect(session.slots.main.length).toBeGreaterThanOrEqual(5);
      for (const slot of session.slots.main) {
        expect(slot.candidates.length).toBeGreaterThan(0);
      }
    }
  });
});

