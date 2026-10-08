import {
  CARDIO_BLOCK_KEYS,
  CARDIO_BLOCK_CAUTION_KEYS,
  CARDIO_ACCESSORY_KEYS,
  POSE_PHASES,
  CORRECTIVE_REGIONS,
  CIRCUIT_STATIONS,
  CIRCUIT_BANNED_KEYS,
  BANNED_MAINS_BY_STYLE,
  getMainExerciseCounts,
} from './workoutStyleConfig.js';
import { classifyImpact } from './workoutSafetyRules.js';

/**
 * Session templates for non-bodybuilding styles (Phase W6).
 *
 * Instead of generic muscle slots, these styles get slots that match what the session really is:
 * a continuous cardio block, a pose flow, a region-specific corrective routine or circuit stations.
 * Candidates come from whitelisted pools, so the model cannot drift into e.g. mountain climbers in a LISS
 * session or shoulder drills in a knee-care session.
 */

const PILATES_KEYS = new Set([
  'the_hundred', 'pilates_roll_up', 'single_leg_circles', 'rolling_like_a_ball', 'single_leg_stretch', 'double_leg_stretch',
  'pilates_scissors', 'criss_cross', 'spine_stretch_forward', 'pilates_saw', 'swan_dive', 'pilates_side_kick', 'pilates_teaser',
  'pilates_swimming', 'pilates_shoulder_bridge', 'leg_pull_front', 'mermaid_side_bend',
]);

function shuffle(array, rng) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function roundTo5(n) {
  return Math.max(5, Math.round(n / 5) * 5);
}

/**
 * Picks ids ordered by "least used this week first" (ties shuffled).
 */
function orderByUse(ids, useCount, rng) {
  return shuffle(ids, rng).sort((a, b) => (useCount.get(a) || 0) - (useCount.get(b) || 0));
}

function makeCtx({ allowedExercises, isCautionMode, exerciseUseCount, rng }) {
  const byId = new Map();
  allowedExercises.forEach((e) => byId.set(e.id, e));
  const safe = (e) => !(isCautionMode && classifyImpact(e) === 'high');
  return { byId, safe, useCount: exerciseUseCount, rng, isCautionMode };
}

function availableKeys(keys, ctx, exclude = new Set()) {
  return keys.filter((k) => ctx.byId.has(k) && !exclude.has(k) && ctx.safe(ctx.byId.get(k)));
}

// ---------------------------------------------------------------------------
// Cardio block (LISS, walking, couch-to-5k, interval cardio)
// ---------------------------------------------------------------------------
/**
 * [work seconds, easy seconds] per round. Couch to 5K alternates running and walking; interval cardio alternates hard and easy.
 */
function intervalPattern(theme, level) {
  if (theme === 'couch_to_5k') return level === 'beginner' ? [60, 120] : [180, 60];
  return level === 'beginner' ? [30, 90] : level === 'advanced' ? [90, 60] : [60, 60];
}

function buildCardioBlockSlots({ theme, targetMinutes, level, ctx, weekState }) {
  const whitelist = CARDIO_BLOCK_KEYS[theme] || CARDIO_BLOCK_KEYS.liss;
  let keys = ctx.isCautionMode ? whitelist.filter((k) => CARDIO_BLOCK_CAUTION_KEYS.has(k)) : whitelist;
  let pool = availableKeys(keys, ctx);
  if (pool.length === 0) {
    // Last resort: any low-impact cardio-category machine/walking exercise that survived the filter.
    pool = [...ctx.byId.values()]
      .filter((e) => e.category === 'cardio' && classifyImpact(e) !== 'high')
      .map((e) => e.id);
  }
  if (pool.length === 0) return { mainSlots: [] };

  const blocks = [];
  const useWeek = (id) => (weekState.modalities.get(id) || 0);
  let ordered = shuffle(pool, ctx.rng).sort((a, b) => useWeek(a) - useWeek(b));
  if (theme === 'couch_to_5k') {
    // Run/walk intervals need a running machine as the first option (walking only when running is excluded).
    ordered = [...ordered.filter((id) => id === 'treadmill_running' || id === 'zone_2_run'), ...ordered.filter((id) => id !== 'treadmill_running' && id !== 'zone_2_run')];
  }

  const twoBlocks = targetMinutes >= 60 && pool.length >= 2;
  const firstMinutes = twoBlocks ? roundTo5(targetMinutes * 0.4) : roundTo5(Math.max(15, targetMinutes * 0.4)); // 0.5 overshot short Couch-to-5K sessions (110-116%)
  const secondMinutes = twoBlocks ? roundTo5(targetMinutes * 0.2) : 0;
  const intervalStyle = theme === 'interval_cardio' || theme === 'couch_to_5k';

  const firstCandidates = ordered.slice(0, 5);
  blocks.push({ minutes: firstMinutes, candidates: firstCandidates });
  if (twoBlocks) {
    const others = ordered.filter((id) => !firstCandidates.slice(0, 2).includes(id));
    blocks.push({ minutes: secondMinutes, candidates: (others.length >= 2 ? others : ordered).slice(0, 5) });
  }

  // Remember the primary modality so the next cardio session of the week prefers a different one.
  blocks.forEach((b) => b.candidates.slice(0, 2).forEach((id) => weekState.modalities.set(id, (weekState.modalities.get(id) || 0) + 1)));

  const mainSlots = blocks.map((b, idx) => {
    const base = {
      role: 'main',
      kind: 'cardio_block',
      muscle: 'cardio',
      pattern: 'aerobic',
      candidates: b.candidates,
      minDurationSec: Math.round(b.minutes * 60 * 0.8),
      blockMinutes: b.minutes,
      interval: intervalStyle,
      blockOrder: idx + 1,
    };
    if (intervalStyle && idx === 0) {
      // Run/walk (couch to 5K) or hard/easy (interval cardio) rounds: sets x (work + recovery) fills the block.
      const [workSec, easySec] = intervalPattern(theme, level);
      const rounds = Math.max(3, Math.round((b.minutes * 60) / (workSec + easySec)));
      return { ...base, sets: rounds, durationSec: workSec, restSec: easySec, intervalWorkSec: workSec, intervalEasySec: easySec };
    }
    return { ...base, sets: 1, durationSec: b.minutes * 60, restSec: 0 };
  });

  // Low-intensity accessories (core stability / posture / glutes) fill the rest of the budget.
  const blockTotal = blocks.reduce((sum, b) => sum + b.minutes, 0);
  // At least two accessories: the validator requires >= 3 mains for sessions of 30+ minutes (block + 2 accessories).
  const accessoryCount = Math.min(5, Math.max(2, Math.ceil((targetMinutes - blockTotal - 10) / 5)));
  const accessoryPool = orderByUse(availableKeys(CARDIO_ACCESSORY_KEYS, ctx), ctx.useCount, ctx.rng);
  for (let i = 0; i < accessoryCount && accessoryPool.length > 0; i++) {
    const start = (i * 3) % accessoryPool.length;
    const candidates = [];
    for (let j = 0; j < Math.min(4, accessoryPool.length); j++) candidates.push(accessoryPool[(start + j) % accessoryPool.length]);
    const first = ctx.byId.get(candidates[0]);
    // Count every offered accessory so the next cardio session of the week is offered different ones.
    new Set(candidates).forEach((id) => ctx.useCount.set(id, (ctx.useCount.get(id) || 0) + 1));
    mainSlots.push({
      role: 'main',
      kind: 'accessory',
      muscle: first?.primaryMuscle || 'core',
      pattern: first?.pattern || 'stability',
      candidates: [...new Set(candidates)],
      sets: 2,
      restSec: 30,
    });
  }

  return { mainSlots };
}

// ---------------------------------------------------------------------------
// Pose flow (yoga, pilates, stretching, mobility)
// ---------------------------------------------------------------------------
function holdSecondsForLevel(level) {
  if (level === 'beginner') return 45;
  if (level === 'intermediate') return 60;
  return 75;
}

function buildPoseFlowSlots({ theme, targetMinutes, level, ctx, weekState, usedInThisSession }) {
  // Items needed to fill the budget minus warm-up/cool-down (~9 min). Minutes per item are calibrated against the
  // time model on real catalog picks (about 40% of yoga poses are held on each side and counted twice).
  const hold = holdSecondsForLevel(level);
  const minutesPerItem =
    theme === 'yoga_basic'
      ? { beginner: 3.8, intermediate: 3.6, advanced: 4.3 }[level] ?? 3.8
      : theme === 'pilates_basic'
        ? 4.1
        : 3.4;
  const n = Math.min(16, Math.max(6, Math.round((targetMinutes - 9) / minutesPerItem)));

  let phases;
  if (theme === 'yoga_basic') {
    phases = POSE_PHASES;
  } else if (theme === 'pilates_basic') {
    phases = [{ id: 'pilates', label: 'پیلاتس', share: 1, keys: [...PILATES_KEYS, 'dead_bug', 'bird_dog', 'glute_bridge_hold', 'cat_cow_stretch'] }];
  } else {
    const generic = [...ctx.byId.values()]
      .filter((e) => (e.category === 'flexibility' || e.category === 'mobility') && ctx.safe(e))
      .map((e) => e.id);
    phases = [{ id: 'general', label: theme === 'mobility' ? 'تحرک‌پذیری' : 'کشش', share: 1, keys: generic }];
  }

  // Slots per phase proportional to share, summing to n.
  const totalShare = phases.reduce((sum, p) => sum + p.share, 0);
  const counts = phases.map((p) => Math.max(1, Math.round((p.share / totalShare) * n)));
  let diff = n - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; diff !== 0 && i < 100; i++) {
    const idx = phases.length > 1 ? (i % phases.length === 0 ? 1 : i % phases.length) : 0;
    if (diff > 0) { counts[idx]++; diff--; } else if (counts[idx] > 1) { counts[idx]--; diff++; }
  }

  const mainSlots = [];
  const weekPoseUse = weekState.poseUses;
  phases.forEach((phase, pIdx) => {
    for (let c = 0; c < counts[pIdx]; c++) {
      const base = availableKeys(phase.keys, ctx, usedInThisSession);
      // Prefer poses not yet used this week (distinct poses across sessions); relax only when the pool is exhausted.
      const unusedThisWeek = base.filter((k) => !(weekPoseUse.get(k) > 0));
      let pool = unusedThisWeek.length > 0 ? unusedThisWeek : base;
      if (unusedThisWeek.length === 0 && base.length > 0) weekState.relaxedPoseReuse = true;
      if (pool.length === 0) {
        const anyFlex = [...ctx.byId.values()]
          .filter((e) => ['flexibility', 'balance', 'mobility'].includes(e.category) && ctx.safe(e) && !usedInThisSession.has(e.id))
          .map((e) => e.id);
        pool = anyFlex;
        weekState.relaxedPoseReuse = true;
      }
      if (pool.length === 0) continue;
      const candidates = orderByUse(pool, ctx.useCount, ctx.rng).slice(0, 4);
      usedInThisSession.add(candidates[0]);
      candidates.slice(0, 1).forEach((id) => weekPoseUse.set(id, (weekPoseUse.get(id) || 0) + 1));
      const first = ctx.byId.get(candidates[0]);
      // Pilates movements are repetition based ("the hundred", roll-up...): reps instead of 60-second holds.
      const prescription = theme === 'pilates_basic'
        ? { sets: 3, reps: '10-12', restSec: 20 }
        : { sets: level === 'beginner' ? 3 : 2, durationSec: hold, restSec: 10 }; // beginners hold shorter, so more rounds fill the session
      mainSlots.push({
        role: 'main',
        kind: 'pose',
        phase: phase.id,
        phaseLabel: phase.label,
        muscle: first?.primaryMuscle || 'full_body',
        pattern: first?.pattern || 'flow',
        candidates,
        ...prescription,
      });
    }
  });

  return { mainSlots };
}

// ---------------------------------------------------------------------------
// Corrective region routines
// ---------------------------------------------------------------------------
function buildCorrectiveSlots({ theme, targetMinutes, occurrenceIdx, ctx, usedInThisSession }) {
  const regions = CORRECTIVE_REGIONS[theme];
  if (!regions) return { mainSlots: [] };

  // One corrective item takes ~5.7 minutes with 3 sets (incl. rest/transition); warm-up + cool-down ~12 minutes.
  const n = Math.min(8, Math.max(3, Math.round((0.85 * targetMinutes - 12) / 5.7)));
  const mainSlots = [];
  const start = (occurrenceIdx * 2) % regions.length;

  for (let step = 0; mainSlots.length < n && step < regions.length * 3; step++) {
    const region = regions[(start + step) % regions.length];
    const keys = availableKeys(region.keys, ctx, usedInThisSession);
    if (keys.length === 0) continue;
    const candidates = orderByUse(keys, ctx.useCount, ctx.rng).slice(0, 4);
    usedInThisSession.add(candidates[0]);
    const first = ctx.byId.get(candidates[0]);
    mainSlots.push({
      role: 'main',
      kind: 'corrective_region',
      region: region.id,
      regionLabel: region.label,
      muscle: first?.primaryMuscle || 'full_body',
      pattern: first?.pattern || 'stability',
      candidates,
      sets: 3,
      restSec: 45,
    });
  }

  return { mainSlots };
}

// ---------------------------------------------------------------------------
// Circuit stations (HIIT, circuit, functional, bodyweight, cross-training)
// ---------------------------------------------------------------------------
function buildCircuitSlots({ theme, targetMinutes, occurrenceIdx, level, ctx, usedInThisSession }) {
  const banned = new Set([...(BANNED_MAINS_BY_STYLE[theme] || []), ...CIRCUIT_BANNED_KEYS]);
  // A 60-minute circuit session needs ~10 stations (each ~3-4 minutes with rounds); 6 stations only fill ~30 minutes.
  const n = Math.min(10, Math.max(5, Math.round((targetMinutes - 12) / 4.5)));
  const work = theme === 'hiit' ? (level === 'beginner' ? 30 : 40) : 40;
  const rest = theme === 'hiit' ? (level === 'beginner' ? 30 : 20) : 20;
  const mainSlots = [];
  const stations = CIRCUIT_STATIONS;
  const start = (occurrenceIdx * 2) % stations.length;

  for (let step = 0; mainSlots.length < n && step < n * 3; step++) {
    const station = stations[(start + step) % stations.length];
    const pool = [...ctx.byId.values()].filter((e) => {
      if (banned.has(e.id) || usedInThisSession.has(e.id) || !ctx.safe(e)) return false;
      if (e.category === 'mobility' || e.category === 'flexibility') return false;
      if (!station.categories.includes(e.category)) return false;
      if (station.muscles && !station.muscles.includes(e.primaryMuscle)) return false;
      return (ctx.useCount.get(e.id) || 0) < 3;
    });
    if (pool.length === 0) continue;
    const ids = orderByUse(pool.map((e) => e.id), ctx.useCount, ctx.rng).slice(0, 5);
    usedInThisSession.add(ids[0]);
    const first = ctx.byId.get(ids[0]);
    mainSlots.push({
      role: 'main',
      kind: 'circuit_station',
      station: station.id,
      stationLabel: station.label,
      muscle: first?.primaryMuscle || 'full_body',
      pattern: first?.pattern || 'compound',
      candidates: ids,
      sets: level === 'beginner' ? 3 : 4,
      durationSec: work,
      restSec: rest,
    });
  }

  return { mainSlots };
}

/**
 * Builds the main slots of one non-gym session. Returns `{ mainSlots: [] }` when the style has no template
 * or the pools are empty (the caller then falls back to the generic muscle-slot builder).
 */
export function buildNonGymMainSlots({
  kind,
  theme,
  allowedExercises,
  targetMinutes,
  level = 'beginner',
  isCautionMode = false,
  exerciseUseCount,
  occurrenceIdx = 0,
  weekState,
  rng = Math.random,
}) {
  const ctx = makeCtx({ allowedExercises, isCautionMode, exerciseUseCount, rng });
  const usedInThisSession = new Set();

  let result;
  switch (kind) {
    case 'cardio_block':
      result = buildCardioBlockSlots({ theme, targetMinutes, level, ctx, weekState });
      break;
    case 'pose_flow':
      result = buildPoseFlowSlots({ theme, targetMinutes, level, ctx, weekState, usedInThisSession });
      break;
    case 'corrective':
      result = buildCorrectiveSlots({ theme, targetMinutes, occurrenceIdx, ctx, usedInThisSession });
      break;
    case 'circuit':
      result = buildCircuitSlots({ theme, targetMinutes, occurrenceIdx, level, ctx, usedInThisSession });
      break;
    default:
      result = { mainSlots: [] };
  }

  const usedIds = new Set();
  result.mainSlots.forEach((slot) => {
    if (slot.candidates?.[0]) usedIds.add(slot.candidates[0]);
  });
  return { mainSlots: result.mainSlots, usedIds };
}

export function createWeekState() {
  return { modalities: new Map(), poseUses: new Map(), relaxedPoseReuse: false };
}
