import prisma from '../../infrastructure/database/prisma.js';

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

  // 1. Fetch all active exercises from DB
  const allExercises = await prisma.exercise.findMany({
    where: { isActive: true },
  });

  // 2. Filter using business rules
  const allowed = allExercises.filter((exercise) => {
    // 1. Discipline check
    const isUniversalCategory =
      exercise.category === 'warmup' ||
      exercise.category === 'stretch' ||
      exercise.category === 'mobility' ||
      exercise.category === 'corrective';

    if (
      !isUniversalCategory &&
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

    // 4. Equipment check
    if (location === 'home') {
      const requiredEquipment = (exercise.equipment || []).filter((eq) => eq !== 'none');
      const hasAllRequired = requiredEquipment.every((eq) => userEquipment.includes(eq));
      if (!hasAllRequired) {
        return false;
      }
    }

    // 5. Injuries / Contraindications check
    if (
      exercise.contraindications &&
      exercise.contraindications.some((inj) => activeInjuryAreas.includes(inj))
    ) {
      return false;
    }

    return true;
  });

  // 3. Sub-sampling (Randomized Pooling) to keep AI prompt small and varied
  // We'll bucket exercises by category
  const warmups = allowed.filter(e => e.category === 'warmup' || e.category === 'mobility');
  const cooldowns = allowed.filter(e => e.category === 'stretch' || e.category === 'corrective');
  const mains = allowed.filter(e => e.category !== 'warmup' && e.category !== 'stretch' && e.category !== 'mobility' && e.category !== 'corrective');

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

  // We map the DB 'key' to 'id' for compatibility with existing code
  return finalSample.map(e => ({
    id: e.key,
    name: e.name,
    category: e.category,
    pattern: e.pattern,
    primaryMuscle: e.primaryMuscle,
    gifUrl: e.gifUrl,
    videoUrl: e.videoUrl
  }));
}
