import {
  DISCIPLINES,
  STYLES,
  GOALS,
  LEVELS,
  SESSION_MINUTES,
  MIN_SESSION_MINUTES,
  MAX_SESSION_MINUTES,
  LOCATIONS,
  EQUIPMENT,
  INJURY_AREAS,
  MEDICAL_CONDITIONS,
  MAX_DISCIPLINES,
  MIN_DAYS_PER_WEEK,
  MAX_DAYS_PER_WEEK,
} from './workoutOptionsConfig.js';

export class WorkoutOptionsService {
  getOptions() {
    return {
      disciplines: DISCIPLINES.map((d) => ({ ...d, isAvailable: true })),
      styles: STYLES.map((s) => ({ ...s, isAvailable: true })),
      goals: GOALS.map((g) => ({ ...g, isAvailable: true })),
      levels: LEVELS.map((l) => ({ ...l, isAvailable: true })),
      sessionMinutes: SESSION_MINUTES,
      minSessionMinutes: MIN_SESSION_MINUTES,
      maxSessionMinutes: MAX_SESSION_MINUTES,
      locations: LOCATIONS.map((loc) => ({ ...loc, isAvailable: true })),
      equipment: EQUIPMENT.map((eq) => ({ ...eq, isAvailable: true })),
      injuryAreas: INJURY_AREAS.map((inj) => ({ ...inj, isAvailable: true, requiresReferral: false })),
      medicalConditions: MEDICAL_CONDITIONS.map((med) => ({ ...med, isAvailable: true })),
      injuries: [...INJURY_AREAS, ...MEDICAL_CONDITIONS].map((inj) => ({
        ...inj,
        isAvailable: true,
        requiresReferral: Boolean(inj.requiresReferral),
      })),
      maxDisciplines: MAX_DISCIPLINES,
      minDaysPerWeek: MIN_DAYS_PER_WEEK,
      maxDaysPerWeek: MAX_DAYS_PER_WEEK,
    };
  }

  getDisciplineById(id) {
    return DISCIPLINES.find((d) => d.id === id) ?? null;
  }

  getStyleById(id) {
    return STYLES.find((s) => s.id === id) ?? null;
  }

  getGoalById(id) {
    return GOALS.find((g) => g.id === id) ?? null;
  }

  getLevelById(id) {
    return LEVELS.find((l) => l.id === id) ?? null;
  }

  getInjuryAreaById(id) {
    return INJURY_AREAS.find((inj) => inj.id === id) ?? null;
  }

  getMedicalConditionById(id) {
    return MEDICAL_CONDITIONS.find((med) => med.id === id) ?? null;
  }

  getInjuryById(id) {
    return this.getInjuryAreaById(id) || this.getMedicalConditionById(id);
  }
}
