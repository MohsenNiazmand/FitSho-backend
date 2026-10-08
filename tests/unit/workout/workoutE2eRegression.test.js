import { filterCatalog } from '../../../src/application/workout/exerciseFilter.js';
import { buildWeeklyWorkoutSkeleton } from '../../../src/application/workout/workoutWeeklySkeleton.js';
import { validateWorkoutPlan } from '../../../src/application/workout/workoutPlanValidator.js';
import { applyWorkoutPlanFallbackCompletion } from '../../../src/application/workout/workoutPlanFallbackCompletion.js';

/**
 * Regression tests for the problems found by the 15-scenario E2E run of 2026-10-08
 * (two 502 failures, missing chest/quads in a two-discipline PPL plan, over-long short corrective sessions,
 * duplicate session titles).
 */

function seededRng(seed = 3) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const base = {
  primaryGoal: 'general_fitness',
  secondaryGoal: null,
  location: 'gym',
  equipment: [],
  injuryAreas: [],
  medicalConditions: [],
  injuryNotes: null,
  painLevel: 0,
};

function idealPlan(skeleton) {
  return {
    summary: 't',
    notes: { progression: 'p', safety: [] },
    sessions: skeleton.sessions.map((s) => ({
      sessionId: s.sessionId,
      sessionNumber: s.sessionNumber,
      title: s.titleSeed,
      focus: ['full_body'],
      durationMin: 60,
      warmup: s.slots.warmup.map((w) => w.candidates[0]).filter(Boolean).slice(0, 3).map((id) => ({ exerciseId: id, sets: 1, reps: null, durationSec: 40, restSec: 10, rpe: 4 })),
      main: s.slots.main.map((slot) => ({
        exerciseId: slot.candidates[0],
        sets: slot.sets || 3,
        reps: slot.durationSec ? null : slot.reps || '10-12',
        durationSec: slot.durationSec || null,
        restSec: slot.restSec ?? 60,
        rpe: 6,
      })),
      cooldown: s.slots.cooldown.map((c) => c.candidates[0]).filter(Boolean).slice(0, 3).map((id) => ({ exerciseId: id, sets: 1, reps: null, durationSec: 40, restSec: 10, rpe: 3 })),
    })),
  };
}

describe('upper/lower repetition policy (U5-A 502)', () => {
  const profile = {
    ...base,
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'upper_lower' },
    primaryGoal: 'muscle_gain',
    level: 'intermediate',
    daysPerWeek: 4,
    sessionMinutes: 60,
    injuryAreas: ['shoulder', 'wrist'],
    painLevel: 3,
  };

  test('repeating lower/upper compounds across the two upper and two lower days is not a hard issue', async () => {
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(4) });
    expect(skeleton.sessions.every((s) => s.style === 'upper_lower')).toBe(true);
    const plan = idealPlan(skeleton);
    // Session 4 repeats the main exercises of session 2 (same muscle group), as in the real failing plan.
    plan.sessions[3].main = JSON.parse(JSON.stringify(plan.sessions[1].main));
    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.filter((i) => i.includes('نباید در چند جلسه تکرار'))).toEqual([]);
  });

  test('bro split still rejects repeated mains', async () => {
    const bro = { ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'bro_split' }, level: 'advanced', daysPerWeek: 3, sessionMinutes: 90 };
    const allowed = await filterCatalog(bro);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile: bro, allowedExercises: allowed, rng: seededRng(4) });
    const plan = idealPlan(skeleton);
    plan.sessions[1].main[0] = { ...plan.sessions[0].main[0] };
    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: bro, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.some((i) => i.includes('نباید در چند جلسه تکرار'))).toBe(true);
  });
});

describe('strength 5x5 fits the time budget (U4-B 502)', () => {
  const profile = { ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'strength_5x5' }, primaryGoal: 'strength', level: 'intermediate', daysPerWeek: 3, sessionMinutes: 60 };

  test('3 heavy lifts at 5x5 with long rests plus one abs accessory, alternating A/B', async () => {
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(8) });
    expect(skeleton.sessions).toHaveLength(3);
    for (const s of skeleton.sessions) {
      const lifts = s.slots.main.filter((sl) => sl.sets === 5);
      expect(lifts).toHaveLength(3);
      for (const l of lifts) {
        expect(l.reps).toBe('5');
        expect(l.restSec).toBeGreaterThanOrEqual(120);
      }
      expect(s.slots.main).toHaveLength(4);
      expect(s.slots.main[3].muscle).toBe('core');
    }
    expect(skeleton.sessions[0].theme).toBe('strength_5x5_a');
    expect(skeleton.sessions[1].theme).toBe('strength_5x5_b');
    expect(skeleton.sessions[2].theme).toBe('strength_5x5_a');
  });

  test('an ideal 5x5 plan is within the budget (< 115%) and passes validation', async () => {
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(8) });
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues).toEqual([]);
  });

  test('a 5x5 plan that is far too long is trimmed by the fallback instead of failing', async () => {
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(8) });
    const plan = idealPlan(skeleton);
    // The model adds three more 5x5 lifts to every session (71-80 minute sessions in the real failure).
    const extra = allowed.filter((e) => e.category === 'strength' && ['legs', 'back', 'chest'].includes(e.primaryMuscle)).slice(30, 36);
    plan.sessions.forEach((s) => {
      extra.slice(0, 3).forEach((e) => s.main.push({ exerciseId: e.id, sets: 5, reps: '5', durationSec: null, restSec: 150, rpe: 8 }));
    });
    const before = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(before.hardOk).toBe(false);
    const completed = applyWorkoutPlanFallbackCompletion({ plan: before.normalizedPlan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(completed).not.toBeNull();
    const after = validateWorkoutPlan({ rawPlan: completed, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(after.hardIssues.filter((i) => i.includes('فراتر رفته'))).toEqual([]);
    expect(completed.sessions.every((s) => s.main.length >= 3)).toBe(true);
  });
});

describe('two-discipline plans keep the real bodybuilding split (U1-C)', () => {
  const profile = {
    ...base,
    disciplines: ['bodybuilding', 'fitness'],
    styles: { bodybuilding: 'push_pull_legs', fitness: 'hiit' },
    primaryGoal: 'muscle_gain',
    secondaryGoal: 'fat_loss',
    level: 'intermediate',
    daysPerWeek: 5,
    sessionMinutes: 60,
  };

  test('bodybuilding sessions are push, pull and legs; chest and quads are covered; HIIT sessions are circuits', async () => {
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(5) });
    const bb = skeleton.sessions.filter((s) => s.style === 'push_pull_legs');
    const hiit = skeleton.sessions.filter((s) => s.style === 'hiit');
    expect(bb.map((s) => s.theme)).toEqual(['push', 'pull', 'legs']);
    expect(hiit).toHaveLength(2);
    hiit.forEach((s) => expect(s.kind).toBe('circuit'));

    const muscles = new Set(bb.flatMap((s) => s.slots.main.map((sl) => sl.muscle)));
    for (const m of ['chest', 'back', 'legs', 'shoulders', 'arms']) expect(muscles.has(m)).toBe(true);
    const legsSession = bb.find((s) => s.theme === 'legs');
    expect(legsSession.slots.main.some((sl) => sl.muscle === 'legs')).toBe(true);
    expect(legsSession.slots.main.some((sl) => sl.muscle === 'arms')).toBe(false);
    const titles = skeleton.sessions.map((s) => s.titleSeed);
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe('short corrective sessions stay inside the budget (U3-C) and titles stay unique (U3-A)', () => {
  test('30-minute knee care sessions have 3-4 mains and an ideal plan is within 110%', async () => {
    const profile = {
      ...base,
      disciplines: ['corrective', 'flexibility'],
      styles: { corrective: 'knee_care', flexibility: 'mobility' },
      primaryGoal: 'pain_relief',
      secondaryGoal: 'flexibility',
      level: 'beginner',
      daysPerWeek: 5,
      sessionMinutes: 30,
      injuryAreas: ['knee'],
      painLevel: 2,
      injuryNotes: 'چند سال پیش منیسک زانو را عمل کردم',
    };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(6) });
    for (const s of skeleton.sessions.filter((x) => x.style === 'knee_care')) {
      expect(s.slots.main.length).toBeGreaterThanOrEqual(3);
      expect(s.slots.main.length).toBeLessThanOrEqual(4);
    }
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.filter((i) => i.includes('فراتر رفته'))).toEqual([]);
  });

  test('a 3-day walking program never repeats a session title seed', async () => {
    const profile = { ...base, disciplines: ['cardio'], styles: { cardio: 'walking_progression' }, level: 'beginner', daysPerWeek: 3, sessionMinutes: 30 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(2) });
    const titles = skeleton.sessions.map((s) => s.titleSeed);
    expect(new Set(titles).size).toBe(3);
  });
});

describe('interval cardio, pilates and accessory rotation (remaining E2E notes)', () => {
  test('couch to 5K: beginner run/walk rounds fill the block, running machine first, plan validates', async () => {
    const profile = {
      ...base,
      disciplines: ['cardio', 'flexibility'],
      styles: { cardio: 'couch_to_5k', flexibility: 'stretching' },
      primaryGoal: 'endurance',
      secondaryGoal: 'flexibility',
      level: 'beginner',
      daysPerWeek: 3,
      sessionMinutes: 40,
    };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(9) });
    const run = skeleton.sessions.find((s) => s.style === 'couch_to_5k');
    const block = run.slots.main.find((sl) => sl.kind === 'cardio_block');
    expect(block.intervalWorkSec).toBe(60);
    expect(block.intervalEasySec).toBe(120);
    expect(block.sets).toBeGreaterThanOrEqual(5);
    expect((block.sets * (block.durationSec + block.restSec)) / 60).toBeGreaterThanOrEqual(block.blockMinutes * 0.85);
    expect(['treadmill_running', 'zone_2_run']).toContain(block.candidates[0]);

    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues).toEqual([]);
  });

  test('interval cardio: hard/easy rounds sized by level', async () => {
    const profile = { ...base, disciplines: ['cardio'], styles: { cardio: 'interval_cardio' }, level: 'intermediate', daysPerWeek: 3, sessionMinutes: 60 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(2) });
    const block = skeleton.sessions[0].slots.main.find((sl) => sl.kind === 'cardio_block');
    expect([block.intervalWorkSec, block.intervalEasySec]).toEqual([60, 60]);
    expect(block.sets).toBeGreaterThanOrEqual(10);
  });

  test('pilates movements are repetition based (3 sets x 10-12 reps), not 60-second holds', async () => {
    const profile = { ...base, disciplines: ['flexibility'], styles: { flexibility: 'pilates_basic' }, level: 'intermediate', daysPerWeek: 3, sessionMinutes: 60 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(3) });
    for (const s of skeleton.sessions) {
      for (const slot of s.slots.main.filter((sl) => sl.kind === 'pose')) {
        expect(slot.reps).toBe('10-12');
        expect(slot.sets).toBe(3);
        expect(slot.durationSec).toBeUndefined();
      }
    }
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.filter((i) => i.includes('زمان تخمینی'))).toEqual([]);
  });

  test('cardio accessories rotate: three LISS sessions are not offered the same accessories', async () => {
    const profile = { ...base, disciplines: ['cardio'], styles: { cardio: 'walking_progression' }, level: 'beginner', daysPerWeek: 3, sessionMinutes: 30 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(12) });
    const firstAccessory = skeleton.sessions.map((s) => s.slots.main.find((sl) => sl.kind === 'accessory')?.candidates[0]);
    expect(new Set(firstAccessory).size).toBeGreaterThanOrEqual(2);
    const all = new Set(skeleton.sessions.flatMap((s) => s.slots.main.filter((sl) => sl.kind === 'accessory').flatMap((sl) => sl.candidates)));
    expect(all.size).toBeGreaterThanOrEqual(6);
  });
});

describe('Round 2 findings: PHUL template, beginner yoga size, legacy elite level', () => {
  test('PHUL: power/hypertrophy upper and lower days keep their muscle groups with power vs volume prescriptions', async () => {
    const profile = { ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'phul' }, primaryGoal: 'muscle_gain', level: 'advanced', daysPerWeek: 4, sessionMinutes: 75 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(5) });
    expect(skeleton.sessions.map((s) => s.theme)).toEqual(['power_upper', 'power_lower', 'hypertrophy_upper', 'hypertrophy_lower']);
    for (const s of skeleton.sessions.filter((x) => x.theme.endsWith('lower'))) {
      for (const slot of s.slots.main) expect(['legs', 'glutes', 'calves', 'core']).toContain(slot.muscle);
    }
    for (const s of skeleton.sessions.filter((x) => x.theme.endsWith('upper'))) {
      for (const slot of s.slots.main) expect(['chest', 'back', 'shoulders', 'arms']).toContain(slot.muscle);
    }
    const power = skeleton.sessions[0].slots.main[0];
    const volume = skeleton.sessions[2].slots.main[0];
    expect(power.reps).toBe('4-6');
    expect(power.restSec).toBeGreaterThanOrEqual(120);
    expect(volume.reps).toBe('8-12');
    expect(volume.restSec).toBeLessThanOrEqual(90);
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues).toEqual([]);
  });

  test.each([
    ['beginner', 45],
    ['beginner', 60],
    ['intermediate', 60],
    ['advanced', 75],
  ])('single-discipline yoga flow for a %s user of %i minutes reaches the 75%% floor (R2-U2-C was a 502)', async (level, minutes) => {
    const profile = { ...base, disciplines: ['flexibility'], styles: { flexibility: 'yoga_basic' }, primaryGoal: 'flexibility', level, daysPerWeek: 3, sessionMinutes: minutes, location: 'home', equipment: ['mat'] };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(7) });
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.filter((i) => i.includes('زمان تخمینی'))).toEqual([]);
  });

  test('advanced-only exercises are never offered to beginners, even for rows that still carry the removed "elite" level', async () => {
    const beginner = { ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'full_body' }, level: 'beginner', daysPerWeek: 2, sessionMinutes: 45, location: 'home', equipment: ['dumbbell', 'bench', 'resistance_band'] };
    const allowed = await filterCatalog(beginner);
    expect(allowed.some((e) => e.id === 'nordic_hamstring_curl')).toBe(false);
    expect(allowed.some((e) => e.id === 'depth_jump' || e.id === 'muscle_up')).toBe(false);
  });
});

describe('Round 2 minor findings', () => {
  test('upper/lower with shoulder and wrist injuries: no lower-body or core filler on upper days (and vice versa)', async () => {
    const profile = {
      ...base,
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'upper_lower' },
      primaryGoal: 'muscle_gain',
      level: 'intermediate',
      daysPerWeek: 4,
      sessionMinutes: 60,
      injuryAreas: ['shoulder', 'wrist'],
      painLevel: 3,
    };
    const allowed = await filterCatalog(profile);
    for (let seed = 1; seed <= 10; seed++) {
      const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(seed) });
      for (const s of skeleton.sessions) {
        const muscles = s.slots.main.map((sl) => sl.muscle);
        if (s.theme === 'upper') muscles.forEach((m) => expect(['chest', 'back', 'shoulders', 'arms']).toContain(m));
        if (s.theme === 'lower') muscles.forEach((m) => expect(['legs', 'glutes', 'calves', 'core']).toContain(m));
      }
    }
  });

  test('a 60-minute 5x5 session lands close to the budget (rest 120 s) and a 90-minute one keeps 150 s rests', async () => {
    const make = (minutes, days) => ({ ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'strength_5x5' }, primaryGoal: 'strength', level: 'intermediate', daysPerWeek: days, sessionMinutes: minutes });
    const p60 = make(60, 3);
    const allowed60 = await filterCatalog(p60);
    const sk60 = buildWeeklyWorkoutSkeleton({ profile: p60, allowedExercises: allowed60, rng: seededRng(8) });
    expect(sk60.sessions[0].slots.main[0].restSec).toBe(120);
    const r60 = validateWorkoutPlan({ rawPlan: idealPlan(sk60), workoutProfile: p60, allowedExercises: allowed60, skeleton: sk60 });
    const minutes60 = r60.normalizedPlan.sessions.map((s) => s.durationMin);
    minutes60.forEach((m) => {
      expect(m).toBeGreaterThanOrEqual(48);
      expect(m).toBeLessThanOrEqual(63);
    });

    const p90 = make(90, 4);
    const allowed90 = await filterCatalog(p90);
    const sk90 = buildWeeklyWorkoutSkeleton({ profile: p90, allowedExercises: allowed90, rng: seededRng(8) });
    expect(sk90.sessions[0].slots.main[0].restSec).toBe(150);
  });
});

describe('Round 3 findings', () => {
  test('PHUL: an upper-body exercise on a lower-body day is a hard issue and the fallback removes it', async () => {
    const profile = { ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'phul' }, primaryGoal: 'muscle_gain', level: 'advanced', daysPerWeek: 4, sessionMinutes: 75 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(5) });
    const plan = idealPlan(skeleton);
    const chestPress = allowed.find((e) => e.primaryMuscle === 'chest' && e.category === 'strength');
    plan.sessions[1].main.push({ exerciseId: chestPress.id, sets: 3, reps: '8-10', durationSec: null, restSec: 90, rpe: 7 });

    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardOk).toBe(false);
    expect(result.hardIssues.some((i) => i.includes('سازگار نیست') && i.includes('پایین‌تنه'))).toBe(true);

    const completed = applyWorkoutPlanFallbackCompletion({ plan: result.normalizedPlan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(completed).not.toBeNull();
    expect(completed.sessions[1].main.some((m) => m.exerciseId === chestPress.id)).toBe(false);
  });

  test('mixed-region sessions (bro split legs + shoulders, full body) are not restricted', async () => {
    const bro = { ...base, disciplines: ['bodybuilding'], styles: { bodybuilding: 'bro_split' }, level: 'advanced', daysPerWeek: 3, sessionMinutes: 90 };
    const allowed = await filterCatalog(bro);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile: bro, allowedExercises: allowed, rng: seededRng(4) });
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: bro, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.filter((i) => i.includes('سازگار نیست'))).toEqual([]);
  });

  test('beginner yoga that the model under-fills (R3-U2-A 502) is completed by the fallback', async () => {
    const profile = { ...base, disciplines: ['flexibility'], styles: { flexibility: 'yoga_basic' }, primaryGoal: 'flexibility', level: 'beginner', daysPerWeek: 3, sessionMinutes: 60, location: 'home', equipment: ['mat'] };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(7) });
    const plan = idealPlan(skeleton);
    // 10 poses, 2 rounds of 45 s instead of the suggested ~13 poses x 3 rounds (about 32 minutes instead of 45+)
    plan.sessions.forEach((s) => {
      s.main = s.main.slice(0, 10).map((m) => ({ ...m, sets: 2, durationSec: 45, restSec: 10 }));
    });
    const before = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(before.hardOk).toBe(false);
    const completed = applyWorkoutPlanFallbackCompletion({ plan: before.normalizedPlan, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(completed).not.toBeNull();
    const after = validateWorkoutPlan({ rawPlan: completed, workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(after.hardIssues).toEqual([]);
  });

  test('single-discipline Couch-to-5K at 40 minutes stays within 108% of the budget', async () => {
    const profile = { ...base, disciplines: ['cardio'], styles: { cardio: 'couch_to_5k' }, primaryGoal: 'endurance', level: 'beginner', daysPerWeek: 3, sessionMinutes: 40 };
    const allowed = await filterCatalog(profile);
    const skeleton = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(9) });
    const result = validateWorkoutPlan({ rawPlan: idealPlan(skeleton), workoutProfile: profile, allowedExercises: allowed, skeleton });
    expect(result.hardIssues).toEqual([]);
    result.normalizedPlan.sessions.forEach((s) => expect(s.durationMin).toBeLessThanOrEqual(43));
  });
});
