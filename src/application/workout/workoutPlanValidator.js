import { randomUUID } from 'node:crypto';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import {
  estimateExerciseSeconds,
  estimateSessionSeconds,
} from './workoutTimeEstimator.js';
import { classifyImpact } from './workoutSafetyRules.js';
import {
  BANNED_MAINS_BY_STYLE,
  UNIVERSAL_EXEMPT_POSES,
  REPETITION_POLICY_BY_STYLE,
} from './workoutStyleConfig.js';

/**
 * Validates a workout plan against time fill, skeleton coverage, impact safety,
 * style-banned movements, duplicate titles, and clones.
 *
 * @returns {{ ok: boolean, hardOk: boolean, issues: string[], hardIssues: string[], softIssues: string[], normalizedPlan: Object|null }}
 */
export function validateWorkoutPlan({
  rawPlan,
  workoutProfile = {},
  allowedExercises = [],
  skeleton = null,
} = {}) {
  const hardIssues = [];
  const softIssues = [];

  if (!rawPlan || typeof rawPlan !== 'object') {
    const msg = 'پاسخ هوش مصنوعی نامعتبر یا خالی است.';
    return { ok: false, hardOk: false, issues: [msg], hardIssues: [msg], softIssues: [], normalizedPlan: null };
  }

  const rawSessions = rawPlan.sessions ?? rawPlan.days;
  const daysPerWeek = Number(workoutProfile.daysPerWeek) || 3;
  const targetMinutes = Number(workoutProfile.sessionMinutes) || 60;
  const isCautionMode = Boolean(allowedExercises.cautionMode ?? skeleton?.isCautionMode);

  const primaryDiscipline = (workoutProfile.disciplines && workoutProfile.disciplines[0]) || 'bodybuilding';
  const primaryStyle = (workoutProfile.styles && workoutProfile.styles[primaryDiscipline]) || primaryDiscipline;
  const isLowIntensityOrRehab = [
    'yoga_basic',
    'stretching',
    'mobility',
    'pilates_basic',
    'corrective',
    'low_back_disc',
    'knee_care',
    'shoulder_care',
    'neck_posture',
    'kyphosis_lordosis',
    'flat_feet',
    'walking_progression',
    'liss',
  ].includes(primaryStyle) || (workoutProfile.disciplines || []).some((d) => ['corrective', 'flexibility'].includes(d));
  const timeFloorPercent = isLowIntensityOrRehab ? 0.60 : 0.70;
  const minRequiredMinutes = Math.round(targetMinutes * timeFloorPercent);
  const maxAllowedMinutes = Math.round(targetMinutes * 1.15);

  if (!Array.isArray(rawSessions) || rawSessions.length !== daysPerWeek) {
    const msg = `تعداد جلسات برنامه (${rawSessions?.length ?? 0}) با روزهای درخواستی (${daysPerWeek}) مطابقت ندارد.`;
    hardIssues.push(msg);
    return { ok: false, hardOk: false, issues: hardIssues, hardIssues, softIssues, normalizedPlan: null };
  }

  const allowedMap = new Map();
  allowedExercises.forEach((ex) => {
    allowedMap.set(ex.id, ex);
  });

  const normalizedSessions = [];
  const sessionMainSets = [];
  const sessionTitles = [];

  for (let i = 0; i < rawSessions.length; i++) {
    const rawSession = rawSessions[i];
    const sessionNumber = i + 1;
    const expectedSessionId = `session_${sessionNumber}`;

    if (!rawSession || typeof rawSession !== 'object') {
      hardIssues.push(`جلسه ${sessionNumber}: ساختار جلسه نامعتبر است.`);
      continue;
    }

    const sessionId = rawSession.sessionId || expectedSessionId;
    if (sessionId !== expectedSessionId || Number(rawSession.sessionNumber) !== sessionNumber) {
      hardIssues.push(`جلسه ${sessionNumber}: شناسه یا شماره جلسه نامعتبر است (${sessionId}).`);
    }

    const title = (typeof rawSession.title === 'string' && rawSession.title.trim())
      ? rawSession.title.trim()
      : `جلسه ${sessionNumber}`;
    sessionTitles.push(title);

    const usedIds = new Set();
    const main = _normalizeExerciseList(rawSession.main, allowedMap, usedIds);
    const warmup = _normalizeExerciseList(rawSession.warmup, allowedMap, usedIds);
    const cooldown = _normalizeExerciseList(rawSession.cooldown, allowedMap, usedIds);

    const minMainCount = targetMinutes >= 30 ? 3 : 2;
    if (main.length < minMainCount) {
      hardIssues.push(`جلسه ${sessionNumber}: تعداد حرکات اصلی معتبر (${main.length}) کمتر از حداقل مجاز (${minMainCount}) است.`);
    }

    // Impact guard in caution mode
    if (isCautionMode) {
      const allSessionItems = [...warmup, ...main, ...cooldown];
      for (const item of allSessionItems) {
        const catItem = allowedMap.get(item.exerciseId);
        if (catItem && classifyImpact(catItem) === 'high') {
          hardIssues.push(`جلسه ${sessionNumber}: حرکت "${catItem.name}" پربرخورد است و با وضعیت آسیب کاربر ناسازگار است.`);
        }
      }
    }

    // Style banned mains check
    const bannedMains = new Set(BANNED_MAINS_BY_STYLE[primaryStyle] || []);
    for (const item of main) {
      const catItem = allowedMap.get(item.exerciseId);
      if (bannedMains.has(item.exerciseId)) {
        hardIssues.push(`جلسه ${sessionNumber}: حرکت "${catItem?.name || item.exerciseId}" به عنوان حرکت اصلی برای سبک ${primaryStyle} غیرمجاز است.`);
      }
    }

    // Track mains for clone check
    const mainIdsSet = new Set(main.map((m) => m.exerciseId));
    sessionMainSets.push(mainIdsSet);

    // Calculate realistic estimated time
    const totalEstSec = estimateSessionSeconds(
      { warmup, main, cooldown },
      allowedMap,
      { location: workoutProfile.location || 'gym' }
    );
    const durationMinEst = Math.max(1, Math.round(totalEstSec / 60));

    // Time fill checks
    if (durationMinEst < minRequiredMinutes) {
      hardIssues.push(
        `جلسه ${sessionNumber}: زمان تخمینی (${durationMinEst} دقیقه) کمتر از ۷۰٪ بودجه زمانی (${targetMinutes} دقیقه) است؛ حداقل ${minRequiredMinutes} دقیقه نیاز است. یک یا دو حرکت اصلی از کاندیدها اضافه کنید.`
      );
    } else if (durationMinEst > maxAllowedMinutes) {
      hardIssues.push(
        `جلسه ${sessionNumber}: زمان تخمینی (${durationMinEst} دقیقه) بیش از ۱۵٪ از بودجه زمانی (${targetMinutes} دقیقه) فراتر رفته است.`
      );
    }

    // Skeleton coverage check
    if (skeleton && skeleton.sessions && skeleton.sessions[i]) {
      const skelSession = skeleton.sessions[i];
      const requiredSlots = skelSession.slots?.main || [];

      for (const slot of requiredSlots) {
        if (!slot.subTarget && !slot.muscle) continue;
        if (!slot.candidates || slot.candidates.length === 0) continue;

        // Check if at least one exercise in main matches this slot
        const hasCoveringExercise = main.some((m) => {
          const catItem = allowedMap.get(m.exerciseId);
          if (!catItem) return false;

          if (slot.subTarget) {
            const key = (catItem.key || catItem.id || '').toLowerCase();
            const muscle = (catItem.primaryMuscle || '').toLowerCase();
            if (slot.subTarget === 'leg_extension' && key.includes('extension')) return true;
            if (slot.subTarget === 'leg_curl' && key.includes('curl')) return true;
            if (slot.subTarget === 'traps_shrug' && (key.includes('shrug') || (muscle === 'shoulders' && catItem.pattern === 'pull'))) return true;
            if (slot.subTarget === 'forearms' && (key.includes('wrist') || key.includes('forearm') || muscle === 'arms')) return true;
            if (slot.subTarget === 'abs' && muscle === 'core') return true;
          }

          if (slot.muscle) {
            if (slot.muscle === 'full_body') return true;
            if (catItem.primaryMuscle === slot.muscle) return true;
            if ((slot.muscle === 'back' || slot.muscle === 'lats') && (catItem.primaryMuscle === 'back' || catItem.primaryMuscle === 'lats')) return true;
            if (slot.muscle === 'glutes' && (catItem.primaryMuscle === 'legs' || catItem.primaryMuscle === 'glutes')) return true;
            if (slot.muscle === 'legs' && (catItem.primaryMuscle === 'legs' || catItem.primaryMuscle === 'glutes')) return true;
            if (slot.muscle === 'arms' && (catItem.primaryMuscle === 'arms' || catItem.primaryMuscle === 'biceps' || catItem.primaryMuscle === 'triceps')) return true;
          }

          return false;
        });

        if (!hasCoveringExercise) {
          const targetName = slot.subTarget || slot.muscle;
          hardIssues.push(`جلسه ${sessionNumber}: حرکت پوشش‌دهنده برای جایگاه ${targetName} وجود ندارد؛ یک حرکت از کاندیدها اضافه کنید.`);
        }
      }
    }

    // Soft checks
    if (warmup.length < 2 || warmup.length > 3) {
      softIssues.push(`جلسه ${sessionNumber}: تعداد حرکات گرم‌کردن (${warmup.length}) خارج از محدوده پیشنهادی ۲ تا ۳ است.`);
    }
    if (cooldown.length < 1 || cooldown.length > 3) {
      softIssues.push(`جلسه ${sessionNumber}: تعداد حرکات سردکردن (${cooldown.length}) خارج از محدوده پیشنهادی ۱ تا ۳ است.`);
    }

    const rawFocus = Array.isArray(rawSession.focus) ? rawSession.focus : [];
    const focus = rawFocus.filter((f) => typeof f === 'string' && f.trim().length > 0);

    normalizedSessions.push({
      sessionId,
      sessionNumber,
      title,
      focus: focus.length > 0 ? focus : ['full_body'],
      durationMin: durationMinEst, // ALWAYS overwritten with realistic estimate
      warmup,
      main,
      cooldown,
    });
  }

  // Clone check between sessions
  const repPolicy = REPETITION_POLICY_BY_STYLE[primaryStyle] || 'single_occurrence';
  for (let a = 0; a < sessionMainSets.length; a++) {
    for (let b = a + 1; b < sessionMainSets.length; b++) {
      const setA = sessionMainSets[a];
      const setB = sessionMainSets[b];
      if (setA.size === 0 || setB.size === 0) continue;

      let intersectionCount = 0;
      for (const id of setA) {
        if (setB.has(id)) intersectionCount++;
      }

      if (repPolicy === 'single_occurrence') {
        if (intersectionCount > 0) {
          hardIssues.push(`جلسه ${a + 1} و جلسه ${b + 1}: حرکات اصلی نباید در چند جلسه تکرار شوند.`);
        }
      } else if (repPolicy === 'circuit_variation_40_pct') {
        const overlapRatioA = intersectionCount / setA.size;
        const overlapRatioB = intersectionCount / setB.size;
        if (overlapRatioA > 0.60 || overlapRatioB > 0.60) {
          hardIssues.push(`جلسه ${a + 1} و جلسه ${b + 1}: بیش از ۶۰٪ حرکات اصلی تکراری هستند؛ تنوع حرکتی جلسات باید حداقل ۴۰٪ باشد.`);
        }
      } else if (repPolicy === 'distinct_poses') {
        for (const id of setA) {
          if (setB.has(id) && !UNIVERSAL_EXEMPT_POSES.has(id)) {
            hardIssues.push(`جلسه ${a + 1} و جلسه ${b + 1}: وضعیت یوگا "${id}" در دو جلسه تکرار شده است.`);
          }
        }
      }
    }
  }

  // Soft check: Duplicate session titles
  const seenTitles = new Set();
  for (let i = 0; i < sessionTitles.length; i++) {
    const t = sessionTitles[i];
    if (seenTitles.has(t)) {
      softIssues.push(`عنوان جلسه ${i + 1} ("${t}") در طول هفته تکراری است.`);
    }
    seenTitles.add(t);
  }

  const normalizedNotes = {
    progression:
      typeof rawPlan.notes?.progression === 'string'
        ? rawPlan.notes.progression
        : 'بار تمرینی را بر اساس اصل اضافه بار تدریجی افزایش دهید.',
    safety: Array.isArray(rawPlan.notes?.safety) ? rawPlan.notes.safety : [],
  };

  const normalizedPlan = {
    summary: typeof rawPlan.summary === 'string' ? rawPlan.summary : null,
    notes: normalizedNotes,
    sessions: normalizedSessions,
  };

  const hardOk = hardIssues.length === 0;

  return {
    ok: hardOk,
    hardOk,
    issues: [...hardIssues, ...softIssues],
    hardIssues,
    softIssues,
    normalizedPlan,
  };
}

/**
 * Validates and normalizes raw plan, maintaining compatibility with existing callers.
 * Throws ExternalServiceError if structural errors occur or duration exceeds the hard limit.
 */
export function validateAndNormalizeWorkoutPlan({
  rawPlan,
  workoutProfile = {},
  allowedExercises = [],
  skeleton = null,
} = {}) {
  const result = validateWorkoutPlan({
    rawPlan,
    workoutProfile,
    allowedExercises,
    skeleton,
  });

  if (!rawPlan || typeof rawPlan !== 'object') {
    throw new ExternalServiceError('AI response is empty or invalid');
  }

  const rawSessions = rawPlan.sessions ?? rawPlan.days;
  const daysPerWeek = Number(workoutProfile.daysPerWeek) || 3;
  if (!Array.isArray(rawSessions) || rawSessions.length !== daysPerWeek) {
    throw new ExternalServiceError(
      `AI response sessions count (${rawSessions?.length}) does not match expected days per week (${daysPerWeek})`
    );
  }

  // Structural session checks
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

    const minMainCount = (workoutProfile.sessionMinutes || 60) >= 30 ? 3 : 2;
    const normSession = result.normalizedPlan?.sessions?.[i];
    if (!normSession || normSession.main.length < minMainCount) {
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }

    const rawFocus = Array.isArray(rawSession.focus) ? rawSession.focus : [];
    if (rawFocus.length === 0) {
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }

    const maxAllowedDurationMin = Math.round((workoutProfile.sessionMinutes || 60) * 1.15);
    const rawDurationMin = _toNumber(rawSession.durationMin, normSession.durationMin);
    if (rawDurationMin > maxAllowedDurationMin || normSession.durationMin > maxAllowedDurationMin) {
      throw new ExternalServiceError('AI response does not match the expected workout schema');
    }
  }

  return result.normalizedPlan;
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
