import { CARDIO_ACCESSORY_KEYS } from './workoutStyleConfig.js';
import prisma from '../../infrastructure/database/prisma.js';
import { EmptyExercisePoolError } from '../../domain/errors/AppError.js';

/**
 * Shuffles an array in place using Fisher-Yates algorithm.
 */
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const INJURY_ALIASES = {
  low_back_disc: ['lower_back'],
  low_back_pain: ['lower_back'],
  neck_disc:     ['neck'],
};

const CARDIO_ACCESSORY_SET = new Set(CARDIO_ACCESSORY_KEYS);

export const LEVEL_HIERARCHY = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  elite: 3, // legacy alias of advanced (the level was removed; kept so unmigrated rows never widen access)
};
const LEGACY_LEVEL_RANK = 3;

export const ALWAYS_AVAILABLE_EQUIPMENT = new Set(['none', 'bodyweight']);
export const WARMUP_CATEGORIES = new Set(['mobility']);
import {
  classifyImpact,
  getExtraContraindications,
  isDeepKneeFlexion,
  detectLowerLimbCaution,
} from './workoutSafetyRules.js';

export const COOLDOWN_CATEGORIES = new Set(['flexibility']);

export async function filterCatalog({
  disciplines = [],
  level = 'beginner',
  location = 'home',
  equipment = [],
  injuryAreas = [],
  injuries = [],
  injuryNotes = '',
  painLevel = 0,
  sample = false,
} = {}) {
  const userDisciplines = Array.isArray(disciplines) ? disciplines : [];
  const userEquipment = Array.isArray(equipment) ? equipment : [];
  const activeInjuryAreas =
    Array.isArray(injuryAreas) && injuryAreas.length > 0
      ? injuryAreas
      : Array.isArray(injuries)
        ? injuries
        : [];

  const expandedInjuries = [
    ...new Set(
      activeInjuryAreas.flatMap((i) => [i, ...(INJURY_ALIASES[i] ?? [])])
    ),
  ];

  const cautionMode = detectLowerLimbCaution({
    injuryAreas: activeInjuryAreas,
    injuryNotes,
  });

  const userLevelRank = LEVEL_HIERARCHY[level] ?? 1;

  // 1. Fetch all active exercises from DB
  const allExercises = await prisma.exercise.findMany({
    where: { isActive: true },
  });

  // 2. Filter using business rules + extra contraindications
  const baseAllowed = allExercises.filter((exercise) => {
    // 1. Discipline check: mobility is universal warmup, flexibility is universal cooldown;
    // otherwise discipline must match userDisciplines.
    const isUniversalWarmup = WARMUP_CATEGORIES.has(exercise.category);
    const isUniversalCooldown = COOLDOWN_CATEGORIES.has(exercise.category);
    // Cardio sessions are complemented by low-intensity core/posture/glute accessories that carry other disciplines.
    const isCardioAccessory = userDisciplines.includes('cardio') && CARDIO_ACCESSORY_SET.has(exercise.key);

    if (
      !isUniversalWarmup &&
      !isUniversalCooldown &&
      !isCardioAccessory &&
      userDisciplines.length > 0 &&
      !exercise.disciplines.some((d) => userDisciplines.includes(d))
    ) {
      return false;
    }

    // 2. Level check (hierarchical: exercise minimum required level must not exceed user's level rank)
    if (exercise.levels && exercise.levels.length > 0) {
      // Unknown (legacy) level values never widen access: an unmigrated "elite" counts as advanced, anything
      // else unknown as the strictest level, so advanced-only exercises are not offered to beginners.
      const minExerciseLevel = Math.min(
        ...exercise.levels.map((l) => LEVEL_HIERARCHY[l] ?? LEGACY_LEVEL_RANK)
      );
      if (minExerciseLevel > userLevelRank) {
        return false;
      }
    }

    // 3. Location check
    if (exercise.locations && exercise.locations.length > 0 && !exercise.locations.includes(location)) {
      return false;
    }

    // 4. Equipment check (OR logic for alternatives)
    if (location === 'home') {
      const requiredEquipment = (exercise.equipment || []).filter(
        (eq) => !ALWAYS_AVAILABLE_EQUIPMENT.has(eq)
      );
      const isEquipmentSatisfied =
        requiredEquipment.length === 0 ||
        requiredEquipment.some((eq) => userEquipment.includes(eq));

      if (!isEquipmentSatisfied) {
        return false;
      }
    }

    // 5. Injuries / Contraindications check (DB tags + code-level extra contraindications)
    const extraContra = getExtraContraindications(exercise.key, { painLevel });
    const allContraindications = [
      ...(exercise.contraindications || []),
      ...extraContra,
    ];

    if (
      allContraindications.some((inj) => expandedInjuries.includes(inj))
    ) {
      return false;
    }

    return true;
  });

  // 3. Apply caution mode safety filter (removes high impact and deep-flexion knee exercises)
  let allowed = baseAllowed;
  if (cautionMode) {
    const safeCandidates = baseAllowed.filter((exercise) => {
      const impact = classifyImpact(exercise);
      if (impact === 'high') {
        return false;
      }
      if (isDeepKneeFlexion(exercise)) {
        return false;
      }
      return true;
    });

    const safeMains = safeCandidates.filter(
      (e) => !WARMUP_CATEGORIES.has(e.category) && !COOLDOWN_CATEGORIES.has(e.category)
    );

    // Graceful fallback if caution mode empties the pool or removes all mains
    if (safeCandidates.length === 0 || safeMains.length === 0) {
      console.warn(
        `[exerciseFilter] Caution mode left empty main pool (${safeMains.length}/${safeCandidates.length}). Falling back to least-impact exercises.`
      );
      // Fall back to low/moderate impact without deep knee flexion, or least available impact
      const nonHigh = baseAllowed.filter((e) => classifyImpact(e) !== 'high');
      allowed = nonHigh.length > 0 ? nonHigh : baseAllowed;
    } else {
      allowed = safeCandidates;
    }
  }

  // 4. Role-based bucketing
  const warmups = allowed.filter((e) => WARMUP_CATEGORIES.has(e.category));
  const cooldowns = allowed.filter((e) => COOLDOWN_CATEGORIES.has(e.category));
  const mains = allowed.filter(
    (e) => !WARMUP_CATEGORIES.has(e.category) && !COOLDOWN_CATEGORIES.has(e.category)
  );

  // Safety guard: ensure exercise pool is not empty
  if (allowed.length === 0 || mains.length === 0) {
    throw new EmptyExercisePoolError();
  }

  // Shuffling & sampling: when sample=true (e.g. for small AI prompts), sample from buckets;
  // otherwise return all allowed exercises deterministically.
  const finalSample = sample
    ? [
        ...shuffleArray(warmups).slice(0, 15),
        ...shuffleArray(mains).slice(0, 50),
        ...shuffleArray(cooldowns).slice(0, 15),
      ]
    : [...warmups, ...mains, ...cooldowns];

  const result = finalSample.map((e) => ({
    id: e.key,
    name: e.name,
    category: e.category,
    pattern: e.pattern,
    primaryMuscle: e.primaryMuscle,
    disciplines: e.disciplines ?? [],
    gifUrl: e.gifUrl,
    videoUrl: e.videoUrl,
  }));
  result.cautionMode = cautionMode;

  return result;
}
