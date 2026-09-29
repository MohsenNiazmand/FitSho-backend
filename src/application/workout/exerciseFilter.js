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

export const LEVEL_HIERARCHY = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  elite: 4,
};

export const ALWAYS_AVAILABLE_EQUIPMENT = new Set(['none', 'bodyweight']);
export const WARMUP_CATEGORIES = new Set(['mobility']);
export const COOLDOWN_CATEGORIES = new Set(['flexibility']);

export async function filterCatalog({
  disciplines = [],
  level = 'beginner',
  location = 'home',
  equipment = [],
  injuryAreas = [],
  injuries = [],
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

  const userLevelRank = LEVEL_HIERARCHY[level] ?? 1;

  // 1. Fetch all active exercises from DB
  const allExercises = await prisma.exercise.findMany({
    where: { isActive: true },
  });

  // 2. Filter using business rules
  const allowed = allExercises.filter((exercise) => {
    // 1. Discipline check: mobility is universal warmup, flexibility is universal cooldown;
    // otherwise discipline must match userDisciplines.
    const isUniversalWarmup = WARMUP_CATEGORIES.has(exercise.category);
    const isUniversalCooldown = COOLDOWN_CATEGORIES.has(exercise.category);

    if (
      !isUniversalWarmup &&
      !isUniversalCooldown &&
      userDisciplines.length > 0 &&
      !exercise.disciplines.some((d) => userDisciplines.includes(d))
    ) {
      return false;
    }

    // 2. Level check (hierarchical: exercise minimum required level must not exceed user's level rank)
    if (exercise.levels && exercise.levels.length > 0) {
      const minExerciseLevel = Math.min(
        ...exercise.levels.map((l) => LEVEL_HIERARCHY[l] ?? 1)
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

    // 5. Injuries / Contraindications check
    if (
      exercise.contraindications &&
      exercise.contraindications.some((inj) => expandedInjuries.includes(inj))
    ) {
      return false;
    }

    return true;
  });

  // 3. Role-based bucketing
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

  return finalSample.map((e) => ({
    id: e.key,
    name: e.name,
    category: e.category,
    pattern: e.pattern,
    primaryMuscle: e.primaryMuscle,
    gifUrl: e.gifUrl,
    videoUrl: e.videoUrl,
  }));
}
