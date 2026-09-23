import {
  DISCIPLINES,
  STYLES,
  GOALS,
  LEVELS,
  SESSION_MINUTES,
  LOCATIONS,
  EQUIPMENT,
  INJURIES,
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
      locations: LOCATIONS.map((loc) => ({ ...loc, isAvailable: true })),
      equipment: EQUIPMENT.map((eq) => ({ ...eq, isAvailable: true })),
      injuries: INJURIES.map((inj) => ({ ...inj, isAvailable: true })),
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

  getInjuryById(id) {
    return INJURIES.find((inj) => inj.id === id) ?? null;
  }
}
