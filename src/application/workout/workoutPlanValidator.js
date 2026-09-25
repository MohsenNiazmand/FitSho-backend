import { randomUUID } from 'node:crypto';
import { ExternalServiceError } from '../../domain/errors/AppError.js';

const WEEK_DAYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

export function validateAndNormalizeWorkoutPlan({ rawPlan, workoutProfile, allowedExercises }) {
  if (!rawPlan || typeof rawPlan !== 'object') {
    throw new ExternalServiceError('AI response is empty or invalid');
  }

  if (!Array.isArray(rawPlan.days) || rawPlan.days.length !== 7) {
    throw new ExternalServiceError('AI response must contain exactly 7 days');
  }

  const allowedMap = new Map();
  allowedExercises.forEach((ex) => {
    allowedMap.set(ex.id, ex);
  });

  const daySet = new Set(rawPlan.days.map((d) => d.day));
  if (!WEEK_DAYS.every((d) => daySet.has(d))) {
    throw new ExternalServiceError('AI response days must cover all 7 week days');
  }

  let nonRestCount = 0;
  const normalizedDays = [];

  for (const weekDay of WEEK_DAYS) {
    const rawDay = rawPlan.days.find((d) => d.day === weekDay);
    if (!rawDay) {
      throw new ExternalServiceError(`Missing day entry for ${weekDay}`);
    }

    const isRest = Boolean(rawDay.isRest);
    if (!isRest) {
      nonRestCount++;
    }

    if (isRest) {
      normalizedDays.push({
        day: weekDay,
        isRest: true,
        title: rawDay.title || 'استراحت و ریکاوری',
        focus: [],
        durationMin: 0,
        warmup: [],
        main: [],
        cooldown: [],
      });
    } else {
      // Main is normalized first so a duplicate prefers staying in the main block.
      const usedIds = new Set();
      const main = _normalizeExerciseList(rawDay.main, allowedMap, usedIds);
      const warmup = _normalizeExerciseList(rawDay.warmup, allowedMap, usedIds);
      const cooldown = _normalizeExerciseList(rawDay.cooldown, allowedMap, usedIds);

      if (main.length < 2) {
        throw new ExternalServiceError('AI response does not match the expected workout schema');
      }

      const durationMin = _toNumber(rawDay.durationMin, workoutProfile.sessionMinutes);
      if (durationMin < 1 || durationMin > workoutProfile.sessionMinutes) {
        throw new ExternalServiceError('AI response does not match the expected workout schema');
      }

      normalizedDays.push({
        day: weekDay,
        isRest: false,
        title: rawDay.title || 'جلسه تمرینی',
        focus: Array.isArray(rawDay.focus) ? rawDay.focus : [],
        durationMin,
        warmup,
        main,
        cooldown,
      });
    }
  }

  if (nonRestCount !== workoutProfile.daysPerWeek) {
    throw new ExternalServiceError(
      `AI response training day count (${nonRestCount}) does not match expected days per week (${workoutProfile.daysPerWeek})`
    );
  }

  const normalizedNotes = {
    progression:
      typeof rawPlan.notes?.progression === 'string'
        ? rawPlan.notes.progression
        : 'بار تمرینی را بر اساس اصل اضافه بار تدریجی افزایش دهید.',
    safety: Array.isArray(rawPlan.notes?.safety) ? rawPlan.notes.safety : [],
  };

  return {
    summary: typeof rawPlan.summary === 'string' ? rawPlan.summary : null,
    notes: normalizedNotes,
    days: normalizedDays,
  };
}

function _normalizeExerciseList(list, allowedMap, usedIds) {
  if (!Array.isArray(list)) return [];

  const result = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;

    const exerciseId = item.exerciseId;
    const catalogItem = allowedMap.get(exerciseId);
    if (!catalogItem || usedIds.has(exerciseId)) {
      // Invalid, forbidden or same-day duplicate exerciseId from the AI -> drop
      continue;
    }
    usedIds.add(exerciseId);

    const sets = Math.min(10, Math.max(1, _toNumber(item.sets, 3)));
    const restSec = Math.min(300, Math.max(0, _toNumber(item.restSec, 60)));
    const rpe = item.rpe !== undefined && item.rpe !== null ? Math.min(10, Math.max(1, _toNumber(item.rpe, 7))) : null;
    const parsedDuration = _toNumber(item.durationSec);
    const durationSec = parsedDuration > 0 ? Math.min(3600, parsedDuration) : null;

    result.push({
      itemId: randomUUID(),
      exerciseId,
      name: catalogItem.name,
      sets,
      reps: item.reps !== undefined && item.reps !== null ? String(item.reps) : null,
      durationSec,
      restSec,
      rpe,
      notes: typeof item.notes === 'string' ? item.notes : null,
    });
  }

  return result;
}

function _toNumber(value, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'string') {
    return fallback;
  }

  const normalized = value
    .trim()
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[^\d.-]/g, '');
  if (!normalized) {
    return fallback;
  }

  const parsed = Number(normalized);

  return Number.isFinite(parsed) ? parsed : fallback;
}
