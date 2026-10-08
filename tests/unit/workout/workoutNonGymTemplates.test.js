import fs from 'node:fs';
import { filterCatalog } from '../../../src/application/workout/exerciseFilter.js';
import {
  buildWeeklyWorkoutSkeleton,
  formatWeeklyWorkoutSkeletonForPrompt,
} from '../../../src/application/workout/workoutWeeklySkeleton.js';
import { validateWorkoutPlan } from '../../../src/application/workout/workoutPlanValidator.js';
import { applyWorkoutPlanFallbackCompletion } from '../../../src/application/workout/workoutPlanFallbackCompletion.js';
import { classifyImpact } from '../../../src/application/workout/workoutSafetyRules.js';
import { estimateExerciseSeconds } from '../../../src/application/workout/workoutTimeEstimator.js';
import {
  CARDIO_BLOCK_KEYS,
  CARDIO_BLOCK_CAUTION_KEYS,
  CARDIO_ACCESSORY_KEYS,
  CORRECTIVE_REGIONS,
} from '../../../src/application/workout/workoutStyleConfig.js';

const profiles = JSON.parse(
  fs.readFileSync(new URL('../../fixtures/workoutPlanSamples/profiles_2026_10_08.json', import.meta.url))
);

function seededRng(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** Builds the "ideal" plan a compliant model would return: first candidate of every slot with the slot prescription. */
function planFromSkeleton(skeleton) {
  return {
    summary: 'test',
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
        reps: slot.durationSec ? null : '10-12',
        durationSec: slot.durationSec || null,
        restSec: slot.restSec ?? 45,
        rpe: 5,
      })),
      cooldown: s.slots.cooldown.map((c) => c.candidates[0]).filter(Boolean).slice(0, 3).map((id) => ({ exerciseId: id, sets: 1, reps: null, durationSec: 40, restSec: 10, rpe: 3 })),
    })),
  };
}

const BALLISTIC_OR_IMPACT = [
  'box_jump', 'broad_jump', 'crossbody_mountain_climbers', 'standard_mountain_climbers', 'kettlebell_swings', 'shuttle_run',
  'stair_running', 'wall_ball_shot', 'burpees', 'jump_rope', 'high_knees', 'shadow_boxing', 'battle_ropes',
];

describe('W6 non-gym templates: LISS + yoga (intermediate, 60 min, no injuries)', () => {
  let allowed;
  let skeleton;
  beforeAll(async () => {
    allowed = await filterCatalog(profiles.lissYoga);
    skeleton = buildWeeklyWorkoutSkeleton({ profile: profiles.lissYoga, allowedExercises: allowed, rng: seededRng(11) });
  });

  test('LISS sessions start with a continuous cardio block from the whitelist only', () => {
    const liss = skeleton.sessions.filter((s) => s.theme === 'liss');
    expect(liss).toHaveLength(2);
    for (const s of liss) {
      expect(s.kind).toBe('cardio_block');
      const blocks = s.slots.main.filter((sl) => sl.kind === 'cardio_block');
      expect(blocks.length).toBeGreaterThanOrEqual(1);
      expect(blocks[0].sets).toBe(1);
      expect(blocks[0].restSec).toBe(0);
      expect(blocks[0].durationSec).toBeGreaterThanOrEqual(15 * 60);
      for (const b of blocks) {
        for (const id of b.candidates) expect(CARDIO_BLOCK_KEYS.liss).toContain(id);
        for (const id of b.candidates) expect(BALLISTIC_OR_IMPACT).not.toContain(id);
      }
      for (const acc of s.slots.main.filter((sl) => sl.kind === 'accessory')) {
        for (const id of acc.candidates) expect(CARDIO_ACCESSORY_KEYS).toContain(id);
      }
      expect(s.slots.main.filter((sl) => sl.kind === 'accessory').length).toBeGreaterThanOrEqual(2);
    }
  });

  test('the two LISS sessions of a week use different primary modalities', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const sk = buildWeeklyWorkoutSkeleton({ profile: profiles.lissYoga, allowedExercises: allowed, rng: seededRng(seed) });
      const first = sk.sessions.filter((s) => s.theme === 'liss').map((s) => s.slots.main[0].candidates[0]);
      expect(new Set(first).size).toBe(2);
    }
  });

  test('yoga sessions are pose flows of 9-16 poses with pose-only candidates', () => {
    const yoga = skeleton.sessions.filter((s) => s.theme === 'yoga_basic');
    expect(yoga).toHaveLength(2);
    for (const s of yoga) {
      expect(s.kind).toBe('pose_flow');
      const poses = s.slots.main.filter((sl) => sl.kind === 'pose');
      expect(poses.length).toBeGreaterThanOrEqual(9);
      expect(poses.length).toBeLessThanOrEqual(16);
      expect(poses.map((p) => p.phase)).toEqual([...poses.map((p) => p.phase)].sort((a, b) => ['opening', 'standing', 'balance', 'floor', 'closing'].indexOf(a) - ['opening', 'standing', 'balance', 'floor', 'closing'].indexOf(b)));
      for (const p of poses) {
        expect(p.durationSec).toBeGreaterThanOrEqual(45);
        expect(p.durationSec).toBeLessThanOrEqual(90);
        for (const id of p.candidates) {
          const ex = allowed.find((e) => e.id === id);
          expect(['flexibility', 'balance', 'mobility']).toContain(ex.category === 'strength' ? 'flexibility' : ex.category);
        }
      }
    }
  });

  test('unilateral poses are doubled by the time model without relying on the AI notes', () => {
    const warrior = estimateExerciseSeconds({ exerciseId: 'warrior_two_pose', sets: 2, durationSec: 60, restSec: 10, notes: '' }, { key: 'warrior_two_pose', category: 'balance' });
    const lotus = estimateExerciseSeconds({ exerciseId: 'bridge_pose', sets: 2, durationSec: 60, restSec: 10, notes: '' }, { key: 'bridge_pose', category: 'flexibility' });
    expect(warrior.isUnilateral).toBe(true);
    expect(lotus.isUnilateral).toBe(false);
    expect(warrior.seconds).toBeGreaterThan(lotus.seconds);
  });

  test('an ideal plan built from the skeleton passes validation (time fill >= 75%, banned mains, clones)', () => {
    const result = validateWorkoutPlan({
      rawPlan: planFromSkeleton(skeleton),
      workoutProfile: profiles.lissYoga,
      allowedExercises: allowed,
      skeleton,
    });
    expect(result.hardIssues).toEqual([]);
    expect(result.hardOk).toBe(true);
  });

  test('a LISS session without a cardio block fails validation', () => {
    const plan = planFromSkeleton(skeleton);
    const lissIdx = skeleton.sessions.findIndex((s) => s.theme === 'liss');
    plan.sessions[lissIdx].main = plan.sessions[lissIdx].main.filter((m) => allowed.find((e) => e.id === m.exerciseId)?.category !== 'cardio');
    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profiles.lissYoga, allowedExercises: allowed, skeleton });
    expect(result.hardOk).toBe(false);
    expect(result.hardIssues.some((i) => i.includes('بلوک کاردیو'))).toBe(true);
  });

  test('a yoga session with only 3 poses fails validation', () => {
    const plan = planFromSkeleton(skeleton);
    const yogaIdx = skeleton.sessions.findIndex((s) => s.theme === 'yoga_basic');
    plan.sessions[yogaIdx].main = plan.sessions[yogaIdx].main.slice(0, 3);
    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profiles.lissYoga, allowedExercises: allowed, skeleton });
    expect(result.hardOk).toBe(false);
    expect(result.hardIssues.some((i) => i.includes('حداقل') && i.includes('حالت'))).toBe(true);
  });

  test('plyometric / ballistic mains in a LISS session are hard issues', () => {
    const plan = planFromSkeleton(skeleton);
    const lissIdx = skeleton.sessions.findIndex((s) => s.theme === 'liss');
    plan.sessions[lissIdx].main.push({ exerciseId: 'box_jump', sets: 3, reps: '10', durationSec: null, restSec: 30, rpe: 8 });
    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profiles.lissYoga, allowedExercises: allowed, skeleton });
    expect(result.hardOk).toBe(false);
  });

  test('fallback completion restores a missing cardio block and missing poses', () => {
    const plan = planFromSkeleton(skeleton);
    const lissIdx = skeleton.sessions.findIndex((s) => s.theme === 'liss');
    const yogaIdx = skeleton.sessions.findIndex((s) => s.theme === 'yoga_basic');
    // The model shortens the long cardio block to 8 minutes (total 18 minutes, below the 21-minute minimum) and gives only 7 poses.
    const firstBlockId = skeleton.sessions[lissIdx].slots.main[0].candidates[0];
    plan.sessions[lissIdx].main = plan.sessions[lissIdx].main.map((m) =>
      m.exerciseId === firstBlockId ? { ...m, durationSec: 480 } : m
    );
    plan.sessions[yogaIdx].main = plan.sessions[yogaIdx].main.slice(0, 7);
    const before = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profiles.lissYoga, allowedExercises: allowed, skeleton });
    expect(before.hardOk).toBe(false);
    const completed = applyWorkoutPlanFallbackCompletion({ plan, workoutProfile: profiles.lissYoga, allowedExercises: allowed, skeleton });
    expect(completed).not.toBeNull();
    const result = validateWorkoutPlan({ rawPlan: completed, workoutProfile: profiles.lissYoga, allowedExercises: allowed, skeleton });
    expect(result.hardIssues.filter((i) => i.includes('بلوک کاردیو') || i.includes('حالت'))).toEqual([]);
    expect(completed.sessions[yogaIdx].main.length).toBeGreaterThanOrEqual(8);
  });

  test('the prompt blueprint describes block, pose and accessory slots', () => {
    const text = formatWeeklyWorkoutSkeletonForPrompt(skeleton);
    expect(text).toContain('بلوک کاردیوی ممتد');
    expect(text).toContain('وضعیت شروع و تنفس');
    expect(text).toContain('حرکت کمکی کم‌شدت');
    expect(text).not.toContain('kettlebell_swings');
  });
});

describe('W6 non-gym templates: LISS + knee care with surgery notes (caution mode)', () => {
  let allowed;
  let skeleton;
  beforeAll(async () => {
    allowed = await filterCatalog(profiles.kneeCareLiss);
    skeleton = buildWeeklyWorkoutSkeleton({ profile: profiles.kneeCareLiss, allowedExercises: allowed, rng: seededRng(5) });
  });

  test('caution mode is on and no candidate anywhere is high impact or ballistic', () => {
    expect(allowed.cautionMode).toBe(true);
    for (const s of skeleton.sessions) {
      for (const slot of [...s.slots.main, ...s.slots.warmup, ...s.slots.cooldown]) {
        for (const id of slot.candidates) {
          const ex = allowed.find((e) => e.id === id);
          expect(classifyImpact(ex)).not.toBe('high');
          expect(BALLISTIC_OR_IMPACT).not.toContain(id);
        }
      }
    }
  });

  test('cardio sessions have a low-impact cardio block; knee-care sessions only corrective knee/hip/ankle regions', () => {
    const cardio = skeleton.sessions.filter((s) => s.theme === 'liss');
    const knee = skeleton.sessions.filter((s) => s.theme === 'knee_care');
    expect(cardio.length).toBeGreaterThan(0);
    expect(knee.length).toBeGreaterThan(0);
    for (const s of cardio) {
      const block = s.slots.main.find((sl) => sl.kind === 'cardio_block');
      expect(block).toBeDefined();
      for (const id of block.candidates) expect(CARDIO_BLOCK_CAUTION_KEYS.has(id)).toBe(true);
    }
    const regionKeys = new Set(CORRECTIVE_REGIONS.knee_care.flatMap((r) => r.keys));
    for (const s of knee) {
      expect(s.kind).toBe('corrective');
      for (const slot of s.slots.main) {
        expect(slot.kind).toBe('corrective_region');
        for (const id of slot.candidates) expect(regionKeys.has(id)).toBe(true);
      }
      expect(s.slots.main.some((sl) => sl.muscle === 'shoulders' || sl.muscle === 'chest')).toBe(false);
    }
  });

  test('knee-care sessions of one week are not identical', () => {
    const knee = skeleton.sessions.filter((s) => s.theme === 'knee_care');
    const first = new Set(knee[0].slots.main.map((sl) => sl.region));
    const second = new Set(knee[1].slots.main.map((sl) => sl.region));
    expect([...first].join()).not.toBe([...second].join());
  });

  test('an ideal plan from the skeleton passes validation; kettlebell swings fail in caution mode', () => {
    const plan = planFromSkeleton(skeleton);
    const ok = validateWorkoutPlan({ rawPlan: plan, workoutProfile: profiles.kneeCareLiss, allowedExercises: allowed, skeleton });
    expect(ok.hardIssues).toEqual([]);

    const bad = planFromSkeleton(skeleton);
    bad.sessions[0].main.push({ exerciseId: 'kettlebell_swings', sets: 3, reps: '15', durationSec: null, restSec: 60, rpe: 7 });
    const withBallistic = validateWorkoutPlan({
      rawPlan: bad,
      workoutProfile: profiles.kneeCareLiss,
      allowedExercises: [...allowed, { id: 'kettlebell_swings', name: 'تاب دادن کتل بل', category: 'cardio', pattern: 'hinge', primaryMuscle: 'glutes' }].map((e) => e),
      skeleton,
    });
    expect(withBallistic.hardIssues.some((i) => i.includes('پربرخورد'))).toBe(true);
  });
});

describe('W6 safety: ballistic movements', () => {
  test('swings, snatches, slams and shuttle runs are high impact; leg swing warm-ups are not', () => {
    expect(classifyImpact({ key: 'kettlebell_swings', category: 'cardio' })).toBe('high');
    expect(classifyImpact({ key: 'medicine_ball_slam', category: 'plyometric' })).toBe('high');
    expect(classifyImpact({ key: 'shuttle_run', category: 'cardio' })).toBe('high');
    expect(classifyImpact({ key: 'leg_swing_front_back', category: 'mobility' })).toBe('low');
  });
});

describe('W6 circuit and remaining non-gym styles', () => {
  const hiitKnee = {
    disciplines: ['fitness', 'corrective'],
    styles: { fitness: 'hiit', corrective: 'knee_care' },
    primaryGoal: 'fat_loss',
    level: 'beginner',
    daysPerWeek: 5,
    sessionMinutes: 60,
    location: 'gym',
    equipment: [],
    injuryAreas: ['knee', 'hip'],
    medicalConditions: [],
    injuryNotes: 'توی ران و ساق پا پلاتین بوده جراحی کردم برداشتم',
    painLevel: 2,
  };

  test('HIIT + knee care: circuit stations without walking, low impact only, distinct circuits', async () => {
    const allowed = await filterCatalog(hiitKnee);
    const sk = buildWeeklyWorkoutSkeleton({ profile: hiitKnee, allowedExercises: allowed, rng: seededRng(3) });
    const hiit = sk.sessions.filter((s) => s.theme === 'hiit');
    const knee = sk.sessions.filter((s) => s.theme === 'knee_care');
    expect(hiit).toHaveLength(3);
    expect(knee).toHaveLength(2);

    const firstCandidates = hiit.map((s) => new Set(s.slots.main.map((sl) => sl.candidates[0])));
    for (const s of hiit) {
      expect(s.kind).toBe('circuit');
      for (const slot of s.slots.main) {
        expect(slot.kind).toBe('circuit_station');
        for (const id of slot.candidates) {
          expect(['brisk_walking', 'nordic_walking', 'graded_walking_program', 'stationary_cycling_rom']).not.toContain(id);
          expect(classifyImpact(allowed.find((e) => e.id === id))).not.toBe('high');
        }
      }
    }
    // Each HIIT session differs from the others by >= 40% of its (first-choice) mains.
    for (let a = 0; a < firstCandidates.length; a++) {
      for (let b = a + 1; b < firstCandidates.length; b++) {
        const overlap = [...firstCandidates[a]].filter((id) => firstCandidates[b].has(id)).length;
        expect(overlap / firstCandidates[a].size).toBeLessThanOrEqual(0.6);
      }
    }
    const titles = sk.sessions.map((s) => s.titleSeed);
    expect(new Set(titles).size).toBe(titles.length);

    const plan = planFromSkeleton(sk);
    const result = validateWorkoutPlan({ rawPlan: plan, workoutProfile: hiitKnee, allowedExercises: allowed, skeleton: sk });
    expect(result.hardIssues).toEqual([]);
  });

  test.each([
    ['pilates_basic', 'flexibility'],
    ['stretching', 'flexibility'],
    ['mobility', 'flexibility'],
    ['walking_progression', 'cardio'],
    ['couch_to_5k', 'cardio'],
    ['interval_cardio', 'cardio'],
    ['low_back_disc', 'corrective'],
    ['shoulder_care', 'corrective'],
    ['neck_posture', 'corrective'],
    ['kyphosis_lordosis', 'corrective'],
    ['flat_feet', 'corrective'],
    ['functional', 'fitness'],
    ['bodyweight', 'fitness'],
  ])('style %s produces non-empty template slots with candidates', async (style, discipline) => {
    const profile = {
      disciplines: [discipline],
      styles: { [discipline]: style },
      primaryGoal: 'general_fitness',
      level: 'beginner',
      daysPerWeek: 3,
      sessionMinutes: 45,
      location: 'gym',
      equipment: [],
      injuryAreas: [],
      medicalConditions: [],
      painLevel: 0,
    };
    const allowed = await filterCatalog(profile);
    const sk = buildWeeklyWorkoutSkeleton({ profile, allowedExercises: allowed, rng: seededRng(9) });
    expect(sk.sessions).toHaveLength(3);
    for (const s of sk.sessions) {
      expect(s.slots.main.length).toBeGreaterThanOrEqual(2);
      for (const slot of s.slots.main) expect(slot.candidates.length).toBeGreaterThan(0);
      expect(s.kind).toBeTruthy();
    }
  });
});
