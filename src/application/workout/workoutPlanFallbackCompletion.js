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
import { BANNED_MAINS_BY_STYLE } from './workoutStyleConfig.js';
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

export function isPlanCompletable({ plan, workoutProfile, allowedExercises }) {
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

  for (const session of plan.sessions) {
    if (!session || typeof session !== 'object') return false;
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
      if (bannedMains.has(item.exerciseId)) {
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
  if (!isPlanCompletable({ plan, workoutProfile, allowedExercises })) {
    return null;
  }

  const allowedMap = new Map();
  allowedExercises.forEach((ex) => allowedMap.set(ex.id, ex));

  const isCautionMode = detectLowerLimbCaution(workoutProfile);
  const primaryDiscipline = workoutProfile.disciplines?.[0] || 'bodybuilding';
  const primaryStyle = workoutProfile.styles?.[primaryDiscipline] || primaryDiscipline;
  const bannedMains = new Set(BANNED_MAINS_BY_STYLE[primaryStyle] || []);
  const targetMinutes = Number(workoutProfile.sessionMinutes) || 60;
  const isYogaOrMobility =
    primaryStyle === 'yoga_basic' || primaryStyle === 'stretching' || primaryStyle === 'mobility';
  const timeFloorPercent = isYogaOrMobility ? 0.65 : 0.7;
  const minRequiredSeconds = targetMinutes * 60 * timeFloorPercent;

  // Deep clone plan
  const completedPlan = JSON.parse(JSON.stringify(plan));

  for (let i = 0; i < completedPlan.sessions.length; i++) {
    const session = completedPlan.sessions[i];
    const skelSession = skeleton?.sessions?.[i];
    const main = session.main || [];
    const usedIdsInSession = new Set(main.map((m) => m.exerciseId));

    // 1. Check and fill missing skeleton slots
    if (skelSession?.slots?.main) {
      for (const slot of skelSession.slots.main) {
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
            if (bannedMains.has(id)) return false;
            return true;
          });

          if (candId) {
            const cat = allowedMap.get(candId);
            const prescription = buildDefaultPrescription(cat, primaryStyle, workoutProfile.level);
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
        if (bannedMains.has(id)) continue;

        const prescription = buildDefaultPrescription(cat, primaryStyle, workoutProfile.level);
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

    session.main = main;
  }

  return completedPlan;
}
