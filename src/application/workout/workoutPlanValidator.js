import { randomUUID } from 'node:crypto';
import { ExternalServiceError } from '../../domain/errors/AppError.js';

export function validateAndNormalizeWorkoutPlan({ rawPlan, workoutProfile, allowedExercises }) {
  if (!rawPlan || typeof rawPlan !== 'object') {
    throw new ExternalServiceError('AI response is empty or invalid');
  }

  const rawSessions = rawPlan.sessions ?? rawPlan.days;
  if (!Array.isArray(rawSessions) || rawSessions.length !== workoutProfile.daysPerWeek) {
    throw new ExternalServiceError(
      `AI response sessions count (${rawSessions?.length}) does not match expected days per week (${workoutProfile.daysPerWeek})`
    );
  }

  const allowedMap = new Map();
  allowedExercises.forEach((ex) => {
    allowedMap.set(ex.id, ex);
  });

  const normalizedSessions = [];

  for (let i = 0; i < rawSessions.length; i++) {
    const rawSession = rawSessions[i];
    if (!rawSession || typeof rawSession !== 'object') {
      throw new ExternalServiceError(`Invalid session object at index ${i}`);
    }

    const sessionNumber = i + 1;
    const expectedSessionId = `session_${sessionNumber}`;
    const sessionId = rawSession.sessionId || expectedSessionId;

    if (sessionId !== expectedSessionId || Number(rawSession.sessionNumber) !== sessionNumber) {
      throw new ExternalServiceError(`Invalid session ID or number for index ${i}`);
    }

    const usedIds = new Set();
    const main = _normalizeExerciseList(rawSession.main, allowedMap, usedIds);
    const warmup = _normalizeExerciseList(rawSession.warmup, allowedMap, usedIds);
    const cooldown = _normalizeExerciseList(rawSession.cooldown, allowedMap, usedIds);

    const minMainCount = workoutProfile.sessionMinutes >= 30 ? 3 : 2;
    if (main.length < minMainCount) {
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }

    const rawFocus = Array.isArray(rawSession.focus) ? rawSession.focus : [];
    const focus = rawFocus.filter((f) => typeof f === 'string' && f.trim().length > 0);
    if (focus.length === 0) {
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }

    const totalEstimatedSec = [...warmup, ...main, ...cooldown].reduce(
      (sum, item) => sum + _calculateEstimatedExerciseSeconds(item),
      0
    );
    const estimatedDurationMin = Math.max(1, Math.round(totalEstimatedSec / 60));
    const maxAllowedDurationMin = Math.round(workoutProfile.sessionMinutes * 1.15);

    if (estimatedDurationMin > maxAllowedDurationMin) {
      console.warn(
        `[workoutPlanValidator] Session ${sessionId} estimated duration (${estimatedDurationMin}m) exceeds limit (${workoutProfile.sessionMinutes}m * 1.15 = ${maxAllowedDurationMin}m)`
      );
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }

    const rawDurationMin = _toNumber(rawSession.durationMin, estimatedDurationMin);
    if (rawDurationMin < 1 || rawDurationMin > maxAllowedDurationMin) {
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }

    let durationMin = rawDurationMin;
    if (rawDurationMin > workoutProfile.sessionMinutes || estimatedDurationMin > workoutProfile.sessionMinutes) {
      console.warn(
        `[workoutPlanValidator] Session ${sessionId} duration slightly exceeds sessionMinutes (${workoutProfile.sessionMinutes}m): raw=${rawDurationMin}m, estimated=${estimatedDurationMin}m. Clamping durationMin to estimate.`
      );
      durationMin = estimatedDurationMin;
    }

    normalizedSessions.push({
      sessionId,
      sessionNumber,
      title: rawSession.title || `جلسه ${sessionNumber}`,
      focus,
      durationMin,
      warmup,
      main,
      cooldown,
    });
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
    sessions: normalizedSessions,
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
      gifUrl: catalogItem.gifUrl || null,
      videoUrl: catalogItem.videoUrl || null,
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

function _calculateEstimatedExerciseSeconds(item) {
  const sets = Math.max(1, item.sets || 1);
  const execSec = item.durationSec && item.durationSec > 0 ? item.durationSec : 40;
  const restSec = typeof item.restSec === 'number' ? Math.max(0, item.restSec) : 60;
  return sets * execSec + sets * restSec;
}
