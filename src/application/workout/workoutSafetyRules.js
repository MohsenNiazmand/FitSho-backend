/**
 * Workout Safety Rules
 * Code-level safety enforcement for catalog contraindications, impact classification,
 * and lower-limb injury/surgery detection from profile notes.
 */

export const HIGH_IMPACT_PATTERNS = [
  'jump',
  'hop',
  'bound',
  'burpee',
  'mountain_climber',
  'high_knees',
  'skater',
  'sprint',
  'jumping_jack',
  'jump_rope',
  'box_',
  'stair_running',
  'tabata',
  'battle_rope',
  'shadow_box',
];

// Ballistic / explosive loaded movements: unsafe for lower-limb cautions even though they are not jumps.
// Not applied to mobility/flexibility/balance items (e.g. leg swing warm-ups).
export const BALLISTIC_PATTERNS = [
  'swing',
  'snatch',
  'power_clean',
  'hang_clean',
  'clean_and',
  'slam',
  'wall_ball',
  'shuttle',
  'medicine_ball_throw',
  'throw',
  'sled_push',
  'sled_pull',
  'bear_crawl',
  'lateral_shuffle',
];

export const LOW_IMPACT_PATTERNS = [
  'walking',
  'walk',
  'cycling',
  'cycle',
  'bike',
  'elliptical',
  'rowing',
  'rower',
  'swimming',
  'swim',
  'aqua',
  'arm_ergometer',
  'ski_erg',
];

export const LOW_IMPACT_CATEGORIES = new Set([
  'mobility',
  'flexibility',
  'balance',
]);

export const DEEP_KNEE_FLEXION_KEYS = new Set([
  'pistol_squat',
  'single_leg_squat',
  'barbell_back_squat',
  'barbell_front_squat',
  'hack_squat',
  'bulgarian_split_squat',
  'jumping_lunges',
  'curtsy_lunge',
  'walking_dumbbell_lunge',
  'dumbbell_forward_lunge',
  'prying_goblet_squat',
  'skater_squat',
]);

/**
 * Patch for under-tagged catalog contraindications.
 */
export const EXTRA_CONTRAINDICATIONS = {
  standard_mountain_climbers: ['knee', 'hip'],
  crossbody_mountain_climbers: ['knee', 'hip'],
  shadow_boxing: ['knee', 'hip', 'ankle'],
  double_under_jump_rope: ['knee', 'ankle'],
  jump_rope: ['knee', 'ankle'],
  jumping_jacks: ['knee', 'ankle'],
  high_knees: ['knee', 'hip', 'ankle'],
  burpees: ['knee', 'hip', 'wrist', 'lower_back'],
  stair_running: ['knee', 'ankle'],
  stair_climber: ['knee'],
  treadmill_running: ['knee', 'ankle'],
  zone_2_run: ['knee', 'ankle'],
  sprint_intervals: ['knee', 'ankle', 'hip'],
  fartlek: ['knee', 'ankle'],
  shuttle_run: ['knee', 'ankle'],
  butt_kicks: ['knee'],
  box_jump: ['knee', 'ankle'],
  jump_squat: ['knee'],
};

/**
 * Normalizes Persian text for consistent keyword searching:
 * Converts Arabic Yeh/Kaf to Persian equivalents, replaces ZWNJ/ZWJ with spaces,
 * and collapses consecutive whitespace.
 */
export function normalizePersianText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/[\u200C\u200D]/g, ' ')
    .replace(/[\s\t\r\n]+/g, ' ')
    .trim();
}

/**
 * Classifies an exercise's impact level: 'high' | 'moderate' | 'low'.
 */
export function classifyImpact(exercise) {
  if (!exercise) return 'moderate';
  const category = (exercise.category || '').toLowerCase();
  const key = (exercise.key || exercise.id || '').toLowerCase();
  const pattern = (exercise.pattern || '').toLowerCase();

  // High impact: category plyometric OR key/pattern matches high impact keywords
  if (category === 'plyometric') return 'high';
  for (const pat of HIGH_IMPACT_PATTERNS) {
    if (key.includes(pat) || pattern.includes(pat)) {
      return 'high';
    }
  }

  // Low impact: mobility/flexibility/balance category OR low impact cardio patterns
  if (LOW_IMPACT_CATEGORIES.has(category)) return 'low';
  for (const pat of BALLISTIC_PATTERNS) {
    if (key.includes(pat) || pattern.includes(pat)) {
      return 'high';
    }
  }
  for (const pat of LOW_IMPACT_PATTERNS) {
    if (key.includes(pat) || pattern.includes(pat)) {
      return 'low';
    }
  }

  return 'moderate';
}

/**
 * Returns extra contraindications for a specific exercise key, including dynamic painLevel rules.
 */
export function getExtraContraindications(exerciseKey, { painLevel = 0 } = {}) {
  const extra = EXTRA_CONTRAINDICATIONS[exerciseKey] ? [...EXTRA_CONTRAINDICATIONS[exerciseKey]] : [];
  if (exerciseKey === 'rowing_machine' && painLevel >= 5) {
    if (!extra.includes('knee')) {
      extra.push('knee');
    }
  }
  return extra;
}

/**
 * Checks whether an exercise is a deep-flexion loaded movement for knees.
 */
export function isDeepKneeFlexion(exercise) {
  if (!exercise) return false;
  const key = (exercise.key || exercise.id || '').toLowerCase();
  return DEEP_KNEE_FLEXION_KEYS.has(key);
}

const SURGERY_KEYWORDS = ['جراحی', 'عمل', 'پلاتین', 'پیچ', 'شکستگی', 'رباط', 'منیسک', 'دیسک'];
const LOWER_LIMB_KEYWORDS = ['ران', 'ساق', 'زانو', 'لگن', 'مچ پا', 'پا', 'کمر'];

/**
 * Detects whether caution mode is warranted for lower-limb safety.
 * Returns true if injuryAreas includes knee/hip/ankle/low_back_disc/low_back_pain/lower_back,
 * OR if injuryNotes mentions surgery/implants/fractures together with a lower-limb keyword.
 */
export function detectLowerLimbCaution(profile = {}) {
  const injuryAreas = Array.isArray(profile.injuryAreas)
    ? profile.injuryAreas
    : Array.isArray(profile.injuries)
      ? profile.injuries
      : [];

  const lowerLimbAreas = new Set([
    'knee',
    'hip',
    'ankle',
    'low_back_disc',
    'low_back_pain',
    'lower_back',
  ]);

  if (injuryAreas.some((area) => lowerLimbAreas.has(area))) {
    return true;
  }

  const rawNotes = profile.injuryNotes || '';
  if (!rawNotes || typeof rawNotes !== 'string') {
    return false;
  }

  const normalized = normalizePersianText(rawNotes);
  if (!normalized) return false;

  const hasSurgery = SURGERY_KEYWORDS.some((kw) => normalized.includes(kw));
  if (!hasSurgery) return false;

  const hasLowerLimb = LOWER_LIMB_KEYWORDS.some((kw) => {
    if (kw === 'پا') {
      // Avoid false matches inside unrelated words by checking word boundaries
      const regex = /(?:^|[^\u0621-\u064A\u067E\u0686\u0698\u06AF\u06CC])(?:پا|پای|پام|پامو|پامون|پاهام|پاهایم)(?:[^\u0621-\u064A\u067E\u0686\u0698\u06AF\u06CC]|$)/;
      return regex.test(normalized);
    }
    return normalized.includes(kw);
  });

  return hasSurgery && hasLowerLimb;
}
