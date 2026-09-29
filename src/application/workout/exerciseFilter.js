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

  // 1. Fetch all active exercises from DB
  const allExercises = await prisma.exercise.findMany({
    where: { isActive: true },
  });

  // 2. Filter using business rules
  const allowed = allExercises.filter((exercise) => {
    // 1. Discipline check: mobility is universal warmup; otherwise discipline must match
    const isUniversalWarmup = WARMUP_CATEGORIES.has(exercise.category);

    if (
      !isUniversalWarmup &&
      userDisciplines.length > 0 &&
      !exercise.disciplines.some((d) => userDisciplines.includes(d))
    ) {
      return false;
    }

    // 2. Level check
    if (exercise.levels && exercise.levels.length > 0 && !exercise.levels.includes(level)) {
      return false;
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

  // Shuffle each bucket
  const shuffledWarmups = shuffleArray(warmups);
  const shuffledCooldowns = shuffleArray(cooldowns);
  const shuffledMains = shuffleArray(mains);

  // Take a generous but limited subset to give AI enough choices without blowing up token limit
  const sampledWarmups = shuffledWarmups.slice(0, 15);
  const sampledCooldowns = shuffledCooldowns.slice(0, 15);
  const sampledMains = shuffledMains.slice(0, 50);

  // Return the combined subset mapped to the format AI prompt builder expects
  const finalSample = [...sampledWarmups, ...sampledMains, ...sampledCooldowns];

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
