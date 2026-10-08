/**
 * Workout Time Estimator
 * Realistic execution time model accounting for rep cadence, per-side holds,
 * rest intervals, and exercise transition overhead.
 */

const UNILATERAL_REGEX = /(?:هر\s*پا|هر\s*طرف|هر\s*دست|هر\s*سمت|تک\s*پا|تک\s*دست|هر\s*پهلو|تک‌پای|تک‌دست|single[_\s-]*leg|single[_\s-]*arm|unilateral)/i;

/**
 * Extracts average repetition count from reps string (e.g. "8-10" -> 9).
 */
export function parseRepsAvg(reps) {
  if (typeof reps === 'number' && Number.isFinite(reps)) {
    return Math.max(1, reps);
  }
  if (!reps || typeof reps !== 'string') {
    return 9;
  }

  const str = reps.trim();
  if (/amrap/i.test(str)) {
    return 10;
  }

  // Handle ranges like "8-10" or "8 to 12"
  const rangeMatch = str.match(/(\d+)\s*(?:-|تا|to)\s*(\d+)/);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return (min + max) / 2;
    }
  }

  // Handle single number like "12"
  const singleMatch = str.match(/\d+/);
  if (singleMatch) {
    const val = Number(singleMatch[0]);
    if (Number.isFinite(val)) {
      return val;
    }
  }

  return 9;
}

/**
 * Checks whether an exercise item or catalog definition is unilateral (per side).
 */
// Poses held on each side regardless of what the AI wrote in the notes.
export const UNILATERAL_POSE_KEYS = new Set([
  'warrior_pose',
  'warrior_two_pose',
  'warrior_three_pose',
  'triangle_pose',
  'extended_side_angle_pose',
  'half_moon_pose',
  'pigeon_pose',
  'low_lunge_pose',
  'tree_pose',
  'eagle_pose',
  'single_leg_stance',
  'single_leg_stretch',
]);

export function isUnilateralMovement(item = {}, catalogExercise = {}) {
  const exerciseKey = String(catalogExercise.key || catalogExercise.id || item.exerciseId || '');
  if (UNILATERAL_POSE_KEYS.has(exerciseKey)) return true;

  const textsToCheck = [
    item.notes,
    item.reps,
    catalogExercise.name,
    catalogExercise.cue,
    catalogExercise.key,
  ].filter(Boolean);

  return textsToCheck.some((txt) => UNILATERAL_REGEX.test(String(txt)));
}

/**
 * Estimates execution seconds for a single exercise item.
 */
export function estimateExerciseSeconds(item = {}, catalogExercise = {}, { isMain = true, location = 'gym' } = {}) {
  const sets = Math.max(1, Number(item.sets) || 1);
  const isUnilateral = isUnilateralMovement(item, catalogExercise);
  const sideMultiplier = isUnilateral ? 2 : 1;

  const durationSec = Number(item.durationSec);
  const hasDuration = Number.isFinite(durationSec) && durationSec > 0;

  let execSec = 0;
  let restSec = 0;
  let transitionSec = 0;

  if (hasDuration) {
    // Time-based exercise (e.g. yoga poses, planks, stretches, cardio intervals)
    execSec = durationSec * sideMultiplier;
    restSec = item.restSec !== undefined && item.restSec !== null ? Math.max(0, Number(item.restSec)) : 10;

    if (isMain) {
      transitionSec = location === 'gym' ? 60 : 20;
    } else {
      transitionSec = 10;
    }
  } else {
    // Repetition-based exercise (e.g. gym lifting, calisthenics)
    const repsAvg = parseRepsAvg(item.reps);
    execSec = (repsAvg * 3.5 + 8) * sideMultiplier;
    restSec = item.restSec !== undefined && item.restSec !== null ? Math.max(0, Number(item.restSec)) : 60;

    if (isMain) {
      const isGymStrength = location === 'gym' && (!catalogExercise.category || catalogExercise.category === 'strength');
      transitionSec = isGymStrength ? 60 : 20;
    } else {
      transitionSec = 10;
    }
  }

  const totalSeconds = sets * (execSec + restSec) + transitionSec;

  return {
    seconds: Math.round(totalSeconds),
    execSec: Math.round(execSec),
    restSec,
    transitionSec,
    isUnilateral,
  };
}

/**
 * Estimates total duration in seconds for an entire workout session.
 */
export function estimateSessionSeconds(session = {}, catalogMap = new Map(), { location = 'gym' } = {}) {
  let totalSec = 0;

  const warmup = Array.isArray(session.warmup) ? session.warmup : [];
  for (const item of warmup) {
    const catalogEx = catalogMap.get(item.exerciseId) || {};
    totalSec += estimateExerciseSeconds(item, catalogEx, { isMain: false, location }).seconds;
  }

  const main = Array.isArray(session.main) ? session.main : [];
  for (const item of main) {
    const catalogEx = catalogMap.get(item.exerciseId) || {};
    totalSec += estimateExerciseSeconds(item, catalogEx, { isMain: true, location }).seconds;
  }

  const cooldown = Array.isArray(session.cooldown) ? session.cooldown : [];
  for (const item of cooldown) {
    const catalogEx = catalogMap.get(item.exerciseId) || {};
    totalSec += estimateExerciseSeconds(item, catalogEx, { isMain: false, location }).seconds;
  }

  return totalSec;
}
