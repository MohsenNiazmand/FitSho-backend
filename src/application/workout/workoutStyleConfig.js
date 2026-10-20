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
  phul: 'single_or_compound_repeat',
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
  phul: {
    4: [
      {
        sessionNumber: 1,
        theme: 'power_upper',
        titleSeed: 'قدرت بالاتنه (Power Upper)',
        requiredSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'mid_chest', sets: 4, reps: '4-6', restSec: 150 },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row', sets: 4, reps: '4-6', restSec: 150 },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'overhead_press', sets: 3, reps: '5-6', restSec: 120 },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'vertical_pull', sets: 3, reps: '5-6', restSec: 120 },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps', sets: 3, reps: '6-8', restSec: 90 },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_compound', sets: 3, reps: '6-8', restSec: 90 },
        ],
      },
      {
        sessionNumber: 2,
        theme: 'power_lower',
        titleSeed: 'قدرت پایین‌تنه (Power Lower)',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound', sets: 4, reps: '4-6', restSec: 180 },
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge', sets: 4, reps: '5-6', restSec: 150 },
          { role: 'main', muscle: 'legs', pattern: 'lunge', subTarget: 'quads_lunge', sets: 3, reps: '6-8', restSec: 90 },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves', sets: 4, reps: '6-8', restSec: 75 },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs', sets: 3, reps: '8-10', restSec: 60 },
        ],
      },
      {
        sessionNumber: 3,
        theme: 'hypertrophy_upper',
        titleSeed: 'هیپرتروفی بالاتنه (Hypertrophy Upper)',
        requiredSlots: [
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'upper_chest', sets: 4, reps: '8-12', restSec: 75 },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'vertical_pull', sets: 4, reps: '8-12', restSec: 75 },
          { role: 'main', muscle: 'shoulders', pattern: 'push', subTarget: 'lateral_raise', sets: 3, reps: '10-15', restSec: 60 },
          { role: 'main', muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row', sets: 3, reps: '8-12', restSec: 75 },
          { role: 'main', muscle: 'chest', pattern: 'push', subTarget: 'fly', sets: 3, reps: '12-15', restSec: 60 },
          { role: 'main', muscle: 'arms', pattern: 'pull', subTarget: 'biceps', sets: 3, reps: '10-12', restSec: 60 },
          { role: 'main', muscle: 'arms', pattern: 'push', subTarget: 'triceps_isolation', sets: 3, reps: '10-12', restSec: 60 },
        ],
      },
      {
        sessionNumber: 4,
        theme: 'hypertrophy_lower',
        titleSeed: 'هیپرتروفی پایین‌تنه (Hypertrophy Lower)',
        requiredSlots: [
          { role: 'main', muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound', sets: 4, reps: '8-12', restSec: 90 },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_extension', sets: 3, reps: '10-15', restSec: 60 },
          { role: 'main', muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge', sets: 3, reps: '8-12', restSec: 75 },
          { role: 'main', muscle: 'legs', pattern: 'hinge', subTarget: 'leg_curl', sets: 3, reps: '10-15', restSec: 60 },
          { role: 'main', muscle: 'legs', pattern: 'lunge', subTarget: 'quads_lunge', sets: 3, reps: '10-12', restSec: 75 },
          { role: 'main', muscle: 'calves', pattern: 'squat', subTarget: 'calves', sets: 4, reps: '12-15', restSec: 45 },
          { role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs', sets: 3, reps: '12-15', restSec: 45 },
        ],
      },
    ],
  },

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

// ---------------------------------------------------------------------------
// Non-gym session templates (Phase W6)
// ---------------------------------------------------------------------------

/** Template kind per style: how the skeleton builds the main slots of a session. */
export const STYLE_KIND = {
  liss: 'cardio_block',
  walking_progression: 'cardio_block',
  couch_to_5k: 'cardio_block',
  interval_cardio: 'cardio_block',
  yoga_basic: 'pose_flow',
  pilates_basic: 'pose_flow',
  stretching: 'pose_flow',
  mobility: 'pose_flow',
  knee_care: 'corrective',
  low_back_disc: 'corrective',
  shoulder_care: 'corrective',
  neck_posture: 'corrective',
  kyphosis_lordosis: 'corrective',
  flat_feet: 'corrective',
  hiit: 'circuit',
  circuit: 'circuit',
  functional: 'circuit',
  bodyweight: 'circuit',
  cross_training: 'circuit',
};

/** Allowed continuous-cardio modalities (whitelist) for steady-state styles. */
export const CARDIO_BLOCK_KEYS = {
  liss: [
    'treadmill_running', 'zone_2_run', 'stationary_bike', 'outdoor_cycling', 'elliptical_trainer', 'rowing_machine',
    'stair_climber', 'ski_erg', 'incline_treadmill_walk', 'brisk_walking', 'nordic_walking', 'graded_walking_program',
    'hiking', 'freestyle_swimming', 'breaststroke', 'aqua_jogging', 'arm_ergometer',
  ],
  walking_progression: [
    'brisk_walking', 'nordic_walking', 'graded_walking_program', 'incline_treadmill_walk', 'hiking', 'outdoor_cycling',
    'stationary_bike', 'elliptical_trainer', 'aqua_jogging',
  ],
  couch_to_5k: ['treadmill_running', 'zone_2_run', 'brisk_walking', 'incline_treadmill_walk', 'graded_walking_program'],
  interval_cardio: [
    'fartlek', 'stationary_bike', 'assault_bike', 'rowing_machine', 'ski_erg', 'elliptical_trainer', 'treadmill_running',
    'incline_treadmill_walk', 'stair_climber', 'sprint_intervals',
  ],
};

/** Low-impact subset used for users with a lower-limb caution. */
export const CARDIO_BLOCK_CAUTION_KEYS = new Set([
  'brisk_walking', 'nordic_walking', 'graded_walking_program', 'incline_treadmill_walk', 'elliptical_trainer', 'stationary_bike',
  'outdoor_cycling', 'rowing_machine', 'ski_erg', 'aqua_jogging', 'freestyle_swimming', 'breaststroke', 'hiking', 'arm_ergometer',
]);

/** Low-intensity accessories allowed next to a cardio block (core stability, posture, glutes). */
export const CARDIO_ACCESSORY_KEYS = [
  'dead_bug', 'bird_dog', 'plank_with_limb_lift', 'mcgill_curl_up', 'mcgill_side_plank', 'pallof_press', 'abdominal_drawing_in',
  'glute_bridge_hold', 'marching_glute_bridge', 'banded_glute_bridge', 'band_pull_apart', 'scapular_retraction_squeeze',
  'prone_cobra', 'superman_hold', 'wall_angels', 'standing_hip_extension_band', 'lateral_band_walk', 'single_leg_stance',
  'bodyweight_single_leg_rdl', 'wall_push_up', 'push_up_plus', 'banded_row',
];

/** Yoga/pilates/stretching flow phases (ordered). Candidates are matched by catalog key. */
export const POSE_PHASES = [
  {
    id: 'opening',
    label: 'شروع و تنفس',
    share: 2,
    keys: ['cat_cow_stretch', 'childs_pose', 'sun_salutation', 'downward_facing_dog', 'sphinx_pose', 'cobra_pose', 'standing_trunk_rotation'],
  },
  {
    id: 'standing',
    label: 'ایستاده',
    share: 4,
    keys: ['warrior_pose', 'warrior_two_pose', 'triangle_pose', 'extended_side_angle_pose', 'chair_pose', 'low_lunge_pose', 'garland_pose', 'warrior_three_pose'],
  },
  {
    id: 'balance',
    label: 'تعادلی',
    share: 2,
    keys: ['tree_pose', 'eagle_pose', 'half_moon_pose', 'boat_pose', 'warrior_three_pose', 'single_leg_stance'],
  },
  {
    id: 'floor',
    label: 'زمینی و کششی',
    share: 3,
    keys: ['pigeon_pose', 'bridge_pose', 'locust_pose', 'happy_baby_pose', 'reclining_bound_angle_pose', 'cobra_pose', 'sphinx_pose', 'supine_spinal_twist'],
  },
  {
    id: 'closing',
    label: 'پایان و آرامش',
    share: 1,
    keys: ['corpse_pose', 'happy_baby_pose', 'reclining_bound_angle_pose', 'childs_pose'],
  },
];

/** Corrective regions: which catalog keys serve each sub-target of a corrective style. */
export const CORRECTIVE_REGIONS = {
  knee_care: [
    { id: 'quad_isometric', label: 'چهارسر (ایزومتریک و دامنه کوتاه)', keys: ['quad_sets', 'short_arc_quad', 'long_arc_quad', 'terminal_knee_extension', 'isometric_leg_extension_hold', 'straight_leg_raise', 'wall_sit', 'spanish_squat'] },
    { id: 'closed_chain', label: 'زنجیره بسته کنترل‌شده', keys: ['sit_to_stand', 'chair_squat', 'step_ups_low_box', 'lateral_step_up', 'eccentric_step_down', 'wall_ball_mini_squat', 'heavy_slow_leg_press', 'decline_board_squat'] },
    { id: 'hamstring_glute', label: 'همسترینگ و باسن', keys: ['band_hamstring_curl', 'stability_ball_leg_curl', 'glute_bridge_hold', 'marching_glute_bridge', 'banded_glute_bridge', 'bodyweight_single_leg_rdl', 'assisted_nordic_curl'] },
    { id: 'hip_stability', label: 'ثبات لگن', keys: ['lateral_band_walk', 'monster_walk_band', 'side_lying_hip_abduction', 'banded_clamshell', 'fire_hydrant', 'hip_hike', 'donkey_kick', 'side_lying_straight_leg_raise', 'seated_banded_hip_abduction'] },
    { id: 'calf_ankle', label: 'ساق و مچ پا', keys: ['eccentric_calf_raise', 'tibialis_raise', 'banded_ankle_dorsiflexion', 'banded_ankle_plantarflexion', 'banded_ankle_inversion_eversion'] },
    { id: 'balance', label: 'تعادل', keys: ['single_leg_stance', 'single_leg_stance_eyes_closed', 'single_leg_balance_bosu', 'star_excursion_balance', 'tree_pose', 'warrior_pose'] },
    { id: 'core', label: 'ثبات مرکزی', keys: ['dead_bug', 'plank_with_limb_lift', 'pallof_press', 'mcgill_curl_up', 'abdominal_drawing_in'] },
  ],
  low_back_disc: [
    { id: 'core_stability', label: 'ثبات مرکزی (مک‌گیل)', keys: ['mcgill_curl_up', 'mcgill_side_plank', 'dead_bug', 'plank_with_limb_lift', 'bear_plank_hover', 'abdominal_drawing_in', 'pallof_press'] },
    { id: 'back_extensors', label: 'بازکننده‌های ستون فقرات', keys: ['superman_hold', 'prone_alternate_arm_leg_lift', 'prone_cobra', 'locust_pose', 'bird_dog'] },
    { id: 'glutes', label: 'باسن', keys: ['glute_bridge_hold', 'marching_glute_bridge', 'banded_glute_bridge', 'donkey_kick', 'fire_hydrant', 'banded_clamshell'] },
    { id: 'hip_mobility', label: 'تحرک لگن', keys: ['cat_cow_stretch', 'hip_cars', 'hip_airplane', 'kneeling_hip_flexor_stretch', 'childs_pose'] },
    { id: 'hip_stability', label: 'ثبات لگن', keys: ['lateral_band_walk', 'side_lying_hip_abduction', 'side_plank_hip_abduction', 'hip_hike'] },
  ],
  shoulder_care: [
    { id: 'rotator_cuff', label: 'روتاتور کاف', keys: ['external_rotation_band', 'internal_rotation_band', 'side_lying_external_rotation', 'standing_er_towel_roll', 'banded_90_90_external_rotation', 'shoulder_isometrics'] },
    { id: 'scapular', label: 'ثبات کتف', keys: ['scaption_raise', 'prone_ytwl_raises', 'prone_incline_y_raise', 'prone_i_raise', 'serratus_punch', 'low_row_kibler', 'lawnmower_exercise', 'robbery_exercise'] },
    { id: 'pulling', label: 'کشش‌ها و پشت', keys: ['band_pull_apart', 'banded_row', 'scapular_retraction_squeeze', 'prone_horizontal_abduction_er'] },
    { id: 'closed_chain', label: 'زنجیره بسته', keys: ['wall_push_up', 'push_up_plus', 'dead_hang'] },
    { id: 'thoracic', label: 'تحرک ستون سینه‌ای', keys: ['wall_angels', 'cat_cow_stretch', 'thread_the_needle', 'open_book_rotation'] },
  ],
  neck_posture: [
    { id: 'deep_neck', label: 'فلکسورهای عمقی گردن', keys: ['chin_tucks', 'banded_chin_tuck', 'craniocervical_flexion', 'deep_neck_flexor_isometrics', 'cervical_isometrics', 'prone_head_lift'] },
    { id: 'scapular', label: 'ثبات کتف', keys: ['scapular_retraction_squeeze', 'band_pull_apart', 'prone_i_raise', 'prone_ytwl_raises', 'banded_row', 'serratus_punch'] },
    { id: 'thoracic', label: 'تحرک قفسه سینه', keys: ['wall_angels', 'cat_cow_stretch', 'standing_chest_stretch_clasped', 'doorway_chest_stretch'] },
  ],
  kyphosis_lordosis: [
    { id: 'upper_back', label: 'پشت و کتف', keys: ['prone_cobra', 'prone_ytwl_raises', 'scapular_retraction_squeeze', 'band_pull_apart', 'banded_row', 'superman_hold', 'locust_pose'] },
    { id: 'core', label: 'ثبات مرکزی', keys: ['dead_bug', 'mcgill_curl_up', 'plank_with_limb_lift', 'abdominal_drawing_in', 'pallof_press'] },
    { id: 'hips', label: 'باسن و لگن', keys: ['glute_bridge_hold', 'marching_glute_bridge', 'kneeling_hip_flexor_stretch', 'donkey_kick'] },
    { id: 'mobility', label: 'تحرک ستون فقرات', keys: ['cat_cow_stretch', 'wall_angels', 'standing_chest_stretch_clasped', 'childs_pose'] },
  ],
  flat_feet: [
    { id: 'foot_ankle', label: 'کف پا و مچ پا', keys: ['banded_ankle_dorsiflexion', 'banded_ankle_plantarflexion', 'banded_ankle_inversion_eversion', 'tibialis_raise', 'eccentric_calf_raise'] },
    { id: 'balance', label: 'تعادل تک‌پا', keys: ['single_leg_stance', 'single_leg_stance_eyes_closed', 'single_leg_balance_bosu', 'star_excursion_balance'] },
    { id: 'hip_stability', label: 'ثبات لگن', keys: ['lateral_band_walk', 'banded_clamshell', 'side_lying_hip_abduction', 'monster_walk_band', 'hip_hike'] },
    { id: 'glutes', label: 'باسن', keys: ['glute_bridge_hold', 'marching_glute_bridge', 'banded_glute_bridge', 'bodyweight_single_leg_rdl'] },
    { id: 'closed_chain', label: 'زنجیره بسته', keys: ['sit_to_stand', 'chair_squat', 'step_ups_low_box', 'wall_sit'] },
  ],
};

/** Circuit stations for HIIT / circuit / functional / bodyweight / cross-training sessions. */
export const CIRCUIT_STATIONS = [
  { id: 'lower_body', label: 'پایین‌تنه', muscles: ['legs', 'glutes', 'calves'], categories: ['strength', 'cardio', 'plyometric'] },
  { id: 'upper_push', label: 'بالاتنه (هل دادن)', muscles: ['chest', 'shoulders', 'arms'], categories: ['strength'] },
  { id: 'cardio', label: 'کاردیو اینتروال', muscles: null, categories: ['cardio'] },
  { id: 'pull_posterior', label: 'کشیدن و زنجیره خلفی', muscles: ['back', 'glutes'], categories: ['strength'] },
  { id: 'core', label: 'مرکز بدن', muscles: ['core'], categories: ['strength', 'cardio'] },
  { id: 'full_body', label: 'کل بدن', muscles: ['full_body'], categories: ['cardio', 'strength'] },
];

/** Keys never allowed as a circuit main (walking/rehab drills are warm-up/cool-down material). */
export const CIRCUIT_BANNED_KEYS = new Set([
  'brisk_walking', 'nordic_walking', 'graded_walking_program', 'backward_walking', 'stationary_cycling_rom', 'arm_ergometer',
]);

/** Body regions used to keep gym sessions pure (upper / lower; core fits both). */
export const BODY_REGION_MUSCLES = [
  ['chest', 'back', 'shoulders', 'arms'],
  ['legs', 'glutes', 'calves'],
  ['core'],
];

export function bodyRegionOf(muscle) {
  const index = BODY_REGION_MUSCLES.findIndex((group) => group.includes(muscle));
  return index < 0 ? null : index;
}

/** Minimum minutes of continuous cardio a cardio-block session must contain. */
export function requiredCardioBlockSeconds(targetMinutes) {
  return Math.max(12 * 60, Math.round(0.35 * (Number(targetMinutes) || 60) * 60));
}
