import { EXERCISE_CATALOG } from './exerciseCatalog.js';

export function filterCatalog({
  disciplines = [],
  level = 'beginner',
  location = 'home',
  equipment = [],
  injuryAreas = [],
  injuries = [],
  catalog = EXERCISE_CATALOG,
} = {}) {
  const userDisciplines = Array.isArray(disciplines) ? disciplines : [];
  const userEquipment = Array.isArray(equipment) ? equipment : [];
  const activeInjuryAreas = Array.isArray(injuryAreas) && injuryAreas.length > 0
    ? injuryAreas
    : (Array.isArray(injuries) ? injuries : []);

  return catalog.filter((exercise) => {
    // 1. Discipline check: Warmup, stretch, mobility and corrective categories are universal.
    // Otherwise, exercise disciplines must overlap with user's selected disciplines.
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
    if (exercise.levels && !exercise.levels.includes(level)) {
      return false;
    }

    // 3. Location check
    if (exercise.locations && !exercise.locations.includes(location)) {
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
}
