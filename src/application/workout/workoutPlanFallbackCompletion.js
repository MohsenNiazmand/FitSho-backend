/**
 * Workout Plan Fallback Completion
 *
 * Completes an underfilled plan in code from skeleton shortlists if:
 * 1. Plan structure is valid (sessions array matches daysPerWeek).
 * 2. Every session has >= 50% time fill.
 * 3. No high-impact exercises in caution mode (safety violations are never auto-completed).
 * 4. No style-banned main exercises.
 * 5. Only completable issues exist (time fill between 50% and floor, or missing skeleton slots).
 */

import { classifyImpact, detectLowerLimbCaution } from './workoutSafetyRules.js';
import { BANNED_MAINS_BY_STYLE, CORRECTIVE_REGIONS, requiredCardioBlockSeconds } from './workoutStyleConfig.js';
import { getSessionTimeFloorPercent, offRegionMessageFor } from './workoutPlanValidator.js';
import { estimateSessionSeconds } from './workoutTimeEstimator.js';

function buildDefaultPrescription(catItem, primaryStyle, level = 'beginner') {
  if (
    primaryStyle === 'yoga_basic' ||
    primaryStyle === 'pilates_basic' ||
    primaryStyle === 'stretching' ||
    primaryStyle === 'mobility'
  ) {
    return {
      sets: 1,
      durationSec: 60,
      restSec: 15,
      rpe: 4,
      notes: 'با تمرکز بر تنفس عمیق و حفظ وضعیت بدون درد اجرا شود',
    };
  }

  if (primaryStyle === 'hiit' || primaryStyle === 'circuit') {
    return {
      sets: 3,
      durationSec: 30,
      restSec: 30,
      rpe: 7,
      notes: 'اجرا در بازه پرتوان با فرم صحیح',
    };
  }

  if (catItem?.category === 'cardio' || catItem?.pattern === 'aerobic') {
    return {
      sets: 1,
      durationSec: 600,
      restSec: 0,
      rpe: 6,
      notes: 'حفظ ریتم یکنواخت و پیوسته',
    };
  }

  // Default: strength / bodybuilding
  if (level === 'advanced') {
    return { sets: 4, reps: '6-8', restSec: 90, rpe: 8.5 };
  }
  if (level === 'intermediate') {
    return { sets: 3, reps: '8-10', restSec: 90, rpe: 8 };
  }
  return { sets: 3, reps: '10-12', restSec: 60, rpe: 7 };
}

/**
 * Whether an exercise covers a skeleton slot (sub-target, muscle or corrective region).
 */
function itemCoversSlot(slot, catItem, skelSession) {
  if (!catItem) return false;
  if (slot.kind === 'corrective_region') {
    const region = (CORRECTIVE_REGIONS[skelSession?.theme] || []).find((r) => r.id === slot.region);
    return region ? region.keys.includes(catItem.id) : true;
  }
  const key = (catItem.key || catItem.id || '').toLowerCase();
  const muscle = (catItem.primaryMuscle || '').toLowerCase();
  if (slot.subTarget) {
    if (slot.subTarget === 'leg_extension' && key.includes('extension')) return true;
    if (slot.subTarget === 'leg_curl' && key.includes('curl')) return true;
    if (slot.subTarget === 'traps_shrug' && (key.includes('shrug') || (muscle === 'shoulders' && catItem.pattern === 'pull'))) return true;
    if (slot.subTarget === 'forearms' && (key.includes('wrist') || key.includes('forearm') || muscle === 'arms')) return true;
    if (slot.subTarget === 'abs' && muscle === 'core') return true;
  }
  if (slot.muscle) {
    if (muscle === slot.muscle) return true;
    if ((slot.muscle === 'glutes' || slot.muscle === 'legs') && (muscle === 'legs' || muscle === 'glutes')) return true;
  }
  return false;
}

export function isPlanCompletable({ plan, workoutProfile, allowedExercises, skeleton = null }) {
  if (!plan || !Array.isArray(plan.sessions) || plan.sessions.length !== workoutProfile.daysPerWeek) {
    return false;
  }

  const allowedMap = new Map();
  allowedExercises.forEach((ex) => allowedMap.set(ex.id, ex));

  const isCautionMode = detectLowerLimbCaution(workoutProfile);
  const primaryDiscipline = workoutProfile.disciplines?.[0] || 'bodybuilding';
  const primaryStyle = workoutProfile.styles?.[primaryDiscipline] || primaryDiscipline;
  const bannedMains = new Set(BANNED_MAINS_BY_STYLE[primaryStyle] || []);

  const targetMinutes = Number(workoutProfile.sessionMinutes) || 60;
  const fiftyPercentSeconds = targetMinutes * 60 * 0.5;

  for (let sIdx = 0; sIdx < plan.sessions.length; sIdx++) {
    const session = plan.sessions[sIdx];
    if (!session || typeof session !== 'object') return false;
    const sessionBans = new Set(BANNED_MAINS_BY_STYLE[skeleton?.sessions?.[sIdx]?.theme] || [...bannedMains]);
    const warmup = Array.isArray(session.warmup) ? session.warmup : [];
    const main = Array.isArray(session.main) ? session.main : [];
    const cooldown = Array.isArray(session.cooldown) ? session.cooldown : [];

    // Check unknown IDs or safety violations
    const allItems = [...warmup, ...main, ...cooldown];
    for (const item of allItems) {
      if (!item?.exerciseId || !allowedMap.has(item.exerciseId)) {
        return false;
      }
      const cat = allowedMap.get(item.exerciseId);
      if (isCautionMode && classifyImpact(cat) === 'high') {
        return false;
      }
    }

    // Check banned mains
    for (const item of main) {
      if (sessionBans.has(item.exerciseId)) {
        return false;
      }
    }

    // Check minimum 50% time budget
    const estSec = estimateSessionSeconds(
      { warmup, main, cooldown },
      allowedMap,
      { location: workoutProfile.location || 'gym' }
    );
    if (estSec < fiftyPercentSeconds) {
      return false;
    }
  }

  return true;
}

export function applyWorkoutPlanFallbackCompletion({
  plan,
  workoutProfile,
  allowedExercises,
  skeleton,
}) {
  if (!isPlanCompletable({ plan, workoutProfile, allowedExercises, skeleton })) {
    return null;
  }

  const allowedMap = new Map();
  allowedExercises.forEach((ex) => allowedMap.set(ex.id, ex));

  const isCautionMode = detectLowerLimbCaution(workoutProfile);
  const primaryDiscipline = workoutProfile.disciplines?.[0] || 'bodybuilding';
  const primaryStyle = workoutProfile.styles?.[primaryDiscipline] || primaryDiscipline;
  const bannedMains = new Set(BANNED_MAINS_BY_STYLE[primaryStyle] || []);
  const targetMinutes = Number(workoutProfile.sessionMinutes) || 60;

  // Deep clone plan
  const completedPlan = JSON.parse(JSON.stringify(plan));

  for (let i = 0; i < completedPlan.sessions.length; i++) {
    const session = completedPlan.sessions[i];
    const skelSession = skeleton?.sessions?.[i];
    const main = session.main || [];
    const usedIdsInSession = new Set(main.map((m) => m.exerciseId));
    const sessionTheme = skelSession?.theme || primaryStyle;
    const sessionKind = skelSession?.kind || null;
    const sessionBans = new Set(BANNED_MAINS_BY_STYLE[sessionTheme] || [...bannedMains]);
    const minRequiredSeconds =
      targetMinutes * 60 * getSessionTimeFloorPercent({ kind: sessionKind, lowIntensity: false });

    // Remove exercises that do not belong to the session's body region (e.g. a chest press on a lower-body day).
    for (let i = main.length - 1; i >= 0; i--) {
      if (offRegionMessageFor(main[i], allowedMap.get(main[i].exerciseId), skelSession)) {
        usedIdsInSession.delete(main[i].exerciseId);
        main.splice(i, 1);
      }
    }

    // W6: template-specific completion (cardio block / pose flow) before the generic muscle-slot completion.
    if (sessionKind === 'cardio_block' && skelSession?.slots?.main) {
      const requiredSec = requiredCardioBlockSeconds(targetMinutes);
      const cardioSec = () =>
        main
          .filter((m) => allowedMap.get(m.exerciseId)?.category === 'cardio' && m.durationSec > 0)
          .reduce((sum, m) => sum + (m.sets || 1) * (m.durationSec + (m.restSec || 0)), 0);
      for (const slot of skelSession.slots.main.filter((sl) => sl.kind === 'cardio_block')) {
        if (cardioSec() >= requiredSec) break;
        const candId = (slot.candidates || []).find((id) => {
          const cat = allowedMap.get(id);
          return cat && !usedIdsInSession.has(id) && !(isCautionMode && classifyImpact(cat) === 'high');
        });
        if (candId) {
          main.push({ exerciseId: candId, sets: slot.sets || 1, durationSec: slot.durationSec, restSec: slot.restSec || 0, rpe: 5, notes: slot.intervalWorkSec ? 'اینتروال کار و ریکاوری فعال طبق برنامه' : 'بلوک کاردیوی ممتد با شدت ثابت و قابل صحبت‌کردن' });
          usedIdsInSession.add(candId);
        }
      }
    }
    if (sessionKind === 'pose_flow' && skelSession?.slots?.main) {
      const poseSlots = skelSession.slots.main.filter((sl) => sl.kind === 'pose');
      const required = Math.min(8, poseSlots.length);
      for (const slot of poseSlots) {
        if (main.length >= required) break;
        const candId = (slot.candidates || []).find((id) => allowedMap.has(id) && !usedIdsInSession.has(id));
        if (candId) {
          main.push({ exerciseId: candId, sets: slot.sets || 2, ...(slot.reps ? { reps: slot.reps } : { durationSec: slot.durationSec || 60 }), restSec: slot.restSec ?? 10, rpe: 4, notes: 'با تنفس عمیق و بدون درد؛ برای حالت‌های یک‌طرفه هر طرف را جداگانه نگه دارید' });
          usedIdsInSession.add(candId);
        }
      }
    }

    // 1. Check and fill missing skeleton slots
    if (skelSession?.slots?.main) {
      for (const slot of skelSession.slots.main) {
        // Template slots (cardio block / pose / accessory / station / region) are completed separately.
        if (['cardio_block', 'pose', 'accessory', 'circuit_station'].includes(slot.kind)) continue;
        if (slot.kind === 'corrective_region') {
          const region = (CORRECTIVE_REGIONS[skelSession.theme] || []).find((r) => r.id === slot.region);
          if (region && !main.some((m) => region.keys.includes(m.exerciseId))) {
            const candId = (slot.candidates || []).find((id) => allowedMap.has(id) && !usedIdsInSession.has(id));
            if (candId) {
              main.push({ exerciseId: candId, sets: slot.sets || 3, reps: '10-12', restSec: slot.restSec ?? 45, rpe: 5 });
              usedIdsInSession.add(candId);
            }
          }
          continue;
        }
        if (!slot.subTarget && !slot.muscle) continue;

        const hasCover = main.some((m) => {
          const catItem = allowedMap.get(m.exerciseId);
          if (!catItem) return false;
          if (slot.subTarget) {
            const key = (catItem.key || catItem.id || '').toLowerCase();
            const muscle = (catItem.primaryMuscle || '').toLowerCase();
            if (slot.subTarget === 'leg_extension' && key.includes('extension')) return true;
            if (slot.subTarget === 'leg_curl' && key.includes('curl')) return true;
            if (
              slot.subTarget === 'traps_shrug' &&
              (key.includes('shrug') || (muscle === 'shoulders' && catItem.pattern === 'pull'))
            )
              return true;
            if (
              slot.subTarget === 'forearms' &&
              (key.includes('wrist') || key.includes('forearm') || muscle === 'arms')
            )
              return true;
            if (slot.subTarget === 'abs' && muscle === 'core') return true;
          }
          if (slot.muscle) {
            if (catItem.primaryMuscle === slot.muscle) return true;
            if (slot.muscle === 'glutes' && (catItem.primaryMuscle === 'legs' || catItem.primaryMuscle === 'glutes'))
              return true;
            if (slot.muscle === 'legs' && (catItem.primaryMuscle === 'legs' || catItem.primaryMuscle === 'glutes'))
              return true;
          }
          return false;
        });

        if (!hasCover && Array.isArray(slot.candidates)) {
          const candId = slot.candidates.find((id) => {
            if (usedIdsInSession.has(id)) return false;
            const cat = allowedMap.get(id);
            if (!cat) return false;
            if (isCautionMode && classifyImpact(cat) === 'high') return false;
            if (sessionBans.has(id)) return false;
            return true;
          });

          if (candId) {
            const cat = allowedMap.get(candId);
            const prescription = buildDefaultPrescription(cat, sessionTheme, workoutProfile.level);
            main.push({
              exerciseId: candId,
              ...prescription,
            });
            usedIdsInSession.add(candId);
          }
        }
      }
    }

    // 2. If session time is still below required minimum, append additional candidates from shortlist
    let estSec = estimateSessionSeconds(
      { warmup: session.warmup || [], main, cooldown: session.cooldown || [] },
      allowedMap,
      { location: workoutProfile.location || 'gym' }
    );

    if (estSec < minRequiredSeconds) {
      const pool = [];
      if (Array.isArray(skelSession?.slots?.main)) {
        skelSession.slots.main.forEach((slot) => {
          if (Array.isArray(slot.candidates)) {
            pool.push(...slot.candidates);
          }
        });
      }
      if (pool.length === 0) {
        allowedExercises.forEach((ex) => {
          if (ex.category !== 'mobility' && ex.category !== 'flexibility') {
            pool.push(ex.id);
          }
        });
      }

      for (const id of pool) {
        if (estSec >= minRequiredSeconds) break;
        if (usedIdsInSession.has(id)) continue;
        const cat = allowedMap.get(id);
        if (!cat) continue;
        if (isCautionMode && classifyImpact(cat) === 'high') continue;
        if (sessionBans.has(id)) continue;

        // Poses and circuit stations keep the skeleton's own prescription (sets / hold / reps / rest).
        const ownSlot = (skelSession?.slots?.main || []).find((sl) => (sl.candidates || []).includes(id) && ['pose', 'circuit_station'].includes(sl.kind));
        const prescription = ownSlot
          ? { sets: ownSlot.sets || 2, ...(ownSlot.reps ? { reps: ownSlot.reps } : { durationSec: ownSlot.durationSec || 60 }), restSec: ownSlot.restSec ?? 10, rpe: 4 }
          : buildDefaultPrescription(cat, sessionTheme, workoutProfile.level);
        main.push({
          exerciseId: id,
          ...prescription,
        });
        usedIdsInSession.add(id);

        estSec = estimateSessionSeconds(
          { warmup: session.warmup || [], main, cooldown: session.cooldown || [] },
          allowedMap,
          { location: workoutProfile.location || 'gym' }
        );
      }
    }

    // Over-long sessions are trimmed (never below the minimum / required slot coverage) instead of failing the request.
    const maxSec = targetMinutes * 60 * 1.05;
    const sessionEst = () =>
      estimateSessionSeconds(
        { warmup: session.warmup || [], main, cooldown: session.cooldown || [] },
        allowedMap,
        { location: workoutProfile.location || 'gym' }
      );
    const minMain =
      sessionKind === 'pose_flow'
        ? Math.min(8, (skelSession?.slots?.main || []).filter((sl) => sl.kind === 'pose').length || 8)
        : targetMinutes >= 30
          ? 3
          : 2;
    const protectedIds = new Set();
    for (const slot of skelSession?.slots?.main || []) {
      if (slot.kind === 'cardio_block') {
        // Every continuous cardio block of the session is protected from trimming.
        main
          .filter((m) => allowedMap.get(m.exerciseId)?.category === 'cardio' && m.durationSec > 0)
          .forEach((m) => protectedIds.add(m.exerciseId));
        continue;
      }
      if (['pose', 'accessory', 'circuit_station'].includes(slot.kind)) continue;
      const covering = main.find((m) => itemCoversSlot(slot, allowedMap.get(m.exerciseId), skelSession));
      if (covering) protectedIds.add(covering.exerciseId);
    }
    while (sessionEst() > maxSec && main.length > minMain) {
      let removeIdx = -1;
      for (let i = main.length - 1; i >= 0; i--) {
        if (!protectedIds.has(main[i].exerciseId)) { removeIdx = i; break; }
      }
      if (removeIdx < 0) break;
      main.splice(removeIdx, 1);
    }

    // Pose flows that are still short get extra rounds (up to 4) on the existing poses.
    if (sessionKind === 'pose_flow') {
      const est = () =>
        estimateSessionSeconds(
          { warmup: session.warmup || [], main, cooldown: session.cooldown || [] },
          allowedMap,
          { location: workoutProfile.location || 'gym' }
        );
      for (let guard = 0; guard < 60 && est() < minRequiredSeconds && main.some((m) => (m.sets || 1) < 4); guard++) {
        const target = main.find((m) => (m.sets || 1) < 4 && (m.sets || 1) === Math.min(...main.map((x) => x.sets || 1)));
        if (!target) break;
        target.sets = (target.sets || 1) + 1;
      }
    }

    session.main = main;
  }

  return completedPlan;
}
