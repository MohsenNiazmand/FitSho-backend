/**
 * Workout Style Configuration
 * Defines exercise counts by duration, gym volume levers, style-specific pools,
 * banned mains, split templates, and repetition policies.
 */

export const BANNED_MAINS_BY_STYLE = {
  hiit: [
    'brisk_walking',
    'nordic_walking',
    'graded_walking_program',
    'backward_walking',
    'stationary_cycling_rom',
  ],
  circuit: [
    'brisk_walking',
    'nordic_walking',
    'graded_walking_program',
    'backward_walking',
    'stationary_cycling_rom',
  ],
  functional: [
    'brisk_walking',
    'nordic_walking',
    'graded_walking_program',
    'backward_walking',
    'stationary_cycling_rom',
  ],
  bodyweight: [
    'brisk_walking',
    'nordic_walking',
    'graded_walking_program',
    'backward_walking',
    'stationary_cycling_rom',
  ],
  cross_training: [
    'brisk_walking',
    'nordic_walking',
    'graded_walking_program',
    'backward_walking',
    'stationary_cycling_rom',
  ],
  liss: [
    'stationary_cycling_rom',
  ],
  walking_progression: [
    'stationary_cycling_rom',
  ],
  couch_to_5k: [
    'stationary_cycling_rom',
  ],
  interval_cardio: [
    'stationary_cycling_rom',
  ],
};

export const UNIVERSAL_EXEMPT_POSES = new Set([
  'child_pose',
  'childs_pose',
  'corpse_pose',
  'savasana',
  'cat_cow_stretch',
  'cat_cow',
]);

/**
 * Main exercise counts by target session duration (minutes).
 */
export function getMainExerciseCounts(durationMin) {
  const d = Number(durationMin) || 60;
  if (d <= 30) return { min: 3, max: 4, target: 3 };
  if (d <= 45) return { min: 4, max: 5, target: 4 };
  if (d <= 60) return { min: 5, max: 7, target: 6 };
  if (d <= 75) return { min: 6, max: 8, target: 7 };
  if (d <= 90) return { min: 8, max: 10, target: 8 };
  return { min: 9, max: 12, target: 10 };
}

/**
 * Gym set counts and rest levers based on session duration.
 */
export function getVolumeLevers(durationMin, style = 'bodybuilding') {
  const d = Number(durationMin) || 60;
  if (style === 'yoga_basic' || style === 'pilates_basic' || style === 'stretching' || style === 'mobility') {
    return {
      sets: 1,
      durationSec: d >= 60 ? 60 : 45,
      restSec: 10,
    };
  }
  if (d <= 45) {
    return { sets: 3, restSec: 60 };
  }
  if (d <= 75) {
    return { sets: 3, restSec: 90 };
  }
  return { sets: 4, restSec: 90 };
}

/**
 * Repetition policies by style.
 */
export const REPETITION_POLICY_BY_STYLE = {
  bro_split: 'single_occurrence',
  push_pull_legs: 'single_or_compound_repeat',
  upper_lower: 'single_or_compound_repeat',
  phul: 'single_occurrence',
  strength_5x5: 'ab_alternation',
  full_body: 'ab_alternation',
  hiit: 'circuit_variation_40_pct',
  circuit: 'circuit_variation_40_pct',
  functional: 'circuit_variation_40_pct',
  bodyweight: 'circuit_variation_40_pct',
  corrective: 'circuit_variation_40_pct',
  knee_care: 'circuit_variation_40_pct',
  low_back_disc: 'circuit_variation_40_pct',
  shoulder_care: 'circuit_variation_40_pct',
  neck_posture: 'circuit_variation_40_pct',
  kyphosis_lordosis: 'circuit_variation_40_pct',
  flat_feet: 'circuit_variation_40_pct',
  liss: 'distinct_modality',
  walking_progression: 'distinct_modality',
  couch_to_5k: 'distinct_modality',
  interval_cardio: 'distinct_modality',
  yoga_basic: 'distinct_poses',
  pilates_basic: 'distinct_poses',
  stretching: 'distinct_poses',
  mobility: 'distinct_poses',
};

/**
 * Split templates defining required slots per session.
 * Slots include specific muscle, pattern, and sub-target filters (e.g. leg_extension, shrug).
 */
export const SPLIT_TEMPLATES = {
  bro_split: {
    3: [
      {
        sessionNumber: 1,
        theme: 'chest_triceps_abs',
        titleSeed: 'سینه، پشت‌بازو و مرکز بدن',
        requiredSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'upper_chest' },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'mid_chest' },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'fly' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_compound' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_isolation' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
        extraSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'chest_accessory' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_accessory' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs_accessory' },
        ],
      },
      {
        sessionNumber: 2,
        theme: 'back_biceps_traps_forearms',
        titleSeed: 'پشت، جلوبازو، کول و ساعد',
        requiredSlots: [
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'vertical_pull' },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row' },
          { role: 'main', muscle: 'back', pattern: 'hinge', subTarget: 'lower_back' },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'rear_delt_row' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps_variation' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'traps_shrug' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'forearms' },
        ],
        extraSlots: [
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'back_accessory' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps_accessory' },
        ],
      },
      {
        sessionNumber: 3,
        theme: 'legs_shoulders',
        titleSeed: 'پا و سرشانه',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_extension' },
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_curl' },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves' },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'overhead_press' },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'lateral_raise' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'rear_delt' },
        ],
        extraSlots: [
          { role: 'main', muscle: 'legs', pattern: 'lunge', subTarget: 'quads_lunge' },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves_variation' },
        ],
      },
    ],
    4: [
      {
        sessionNumber: 1,
        theme: 'chest_biceps',
        titleSeed: 'سینه و جلوبازو',
        requiredSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'upper_chest' },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'mid_chest' },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'fly' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps_variation' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'forearms' },
        ],
      },
      {
        sessionNumber: 2,
        theme: 'legs_abs',
        titleSeed: 'پا (چهارسر، همسترینگ، ساق) و شکم',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_extension' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_curl' },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
      },
      {
        sessionNumber: 3,
        theme: 'shoulders_triceps_traps',
        titleSeed: 'سرشانه، کول و پشت‌بازو',
        requiredSlots: [
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'overhead_press' },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'lateral_raise' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'rear_delt' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'traps_shrug' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_compound' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_isolation' },
        ],
      },
      {
        sessionNumber: 4,
        theme: 'back_hamstrings',
        titleSeed: 'پشت، زیربغل و همسترینگ',
        requiredSlots: [
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'vertical_pull' },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row' },
          { role: 'main', muscle: 'back', pattern: 'hinge', subTarget: 'lower_back' },
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
      },
    ],
  },
  push_pull_legs: {
    3: [
      {
        sessionNumber: 1,
        theme: 'push',
        titleSeed: 'پوش (سینه، سرشانه و پشت‌بازو)',
        requiredSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'upper_chest' },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'mid_chest' },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'fly' },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'overhead_press' },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'lateral_raise' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_compound' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_isolation' },
        ],
      },
      {
        sessionNumber: 2,
        theme: 'pull',
        titleSeed: 'پول (پشت، جلوبازو، کول و ساعد)',
        requiredSlots: [
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'vertical_pull' },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row' },
          { role: 'main', muscle: 'back', pattern: 'hinge', subTarget: 'lower_back' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'rear_delt' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps_variation' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'traps_shrug' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'forearms' },
        ],
      },
      {
        sessionNumber: 3,
        theme: 'legs',
        titleSeed: 'لگ (چهارسر، همسترینگ، باسن، ساق و شکم)',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_extension' },
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_curl' },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
      },
    ],
  },
  upper_lower: {
    2: [
      {
        sessionNumber: 1,
        theme: 'upper',
        titleSeed: 'بالاتنه کامل',
        requiredSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push' },
          { role: 'main', muscle: 'back', pattern: 'pull' },
          { role: 'main', muscle: 'shoulders', pattern: 'push' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_compound' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'traps_shrug' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'forearms' },
        ],
      },
      {
        sessionNumber: 2,
        theme: 'lower',
        titleSeed: 'پایین‌تنه و مرکز بدن',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_extension' },
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_curl' },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
      },
    ],
  },
  full_body: {
    3: [
      {
        sessionNumber: 1,
        theme: 'full_body_a',
        titleSeed: 'فول‌بادی تمرکز بر چهارسر و سینه',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_extension' },
          { role: 'main', muscle: 'chest', pattern: 'push' },
          { role: 'main', muscle: 'back', pattern: 'pull' },
          { role: 'main', muscle: 'shoulders', pattern: 'push' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
      },
      {
        sessionNumber: 2,
        theme: 'full_body_b',
        titleSeed: 'فول‌بادی تمرکز بر همسترینگ، پشت و کول',
        requiredSlots: [
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge' },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_curl' },
          { role: 'main', muscle: 'back', pattern: 'pull' },
          { role: 'main', muscle: 'shoulders', pattern: 'pull', subTarget: 'traps_shrug' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps' },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_compound' },
        ],
      },
      {
        sessionNumber: 3,
        theme: 'full_body_c',
        titleSeed: 'فول‌بادی ترکیبی با ساعد و ساق',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat' },
          { role: 'main', muscle: 'chest', pattern: 'push' },
          { role: 'main', muscle: 'back', pattern: 'pull' },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves' },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'forearms' },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs' },
        ],
      },
    ],
  },
};
