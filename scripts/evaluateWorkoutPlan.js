#!/usr/bin/env node
/**
 * Offline evaluation script for weekly workout plans.
 * Scores a plan against a profile without network or database dependencies.
 *
 * Usage:
 *   node scripts/evaluateWorkoutPlan.js <fixture.json>
 *   node scripts/evaluateWorkoutPlan.js <profile.json> <plan.json>
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { exercises as EXERCISES_SEED_DATA } from '../prisma/seedExercises.js';
import { classifyImpact, detectLowerLimbCaution } from '../src/application/workout/workoutSafetyRules.js';
import {
  BANNED_MAINS_BY_STYLE,
  REPETITION_POLICY_BY_STYLE,
  UNIVERSAL_EXEMPT_POSES,
} from '../src/application/workout/workoutStyleConfig.js';
import { estimateSessionSeconds } from '../src/application/workout/workoutTimeEstimator.js';
import { buildWeeklyWorkoutSkeleton } from '../src/application/workout/workoutWeeklySkeleton.js';

export function evaluateWorkoutPlan(profile, plan, catalogExercises = null) {
  if (!profile || !plan) {
    throw new Error('Both profile and plan are required for evaluation');
  }

  const catalog = Array.isArray(catalogExercises) && catalogExercises.length > 0
    ? catalogExercises
    : EXERCISES_SEED_DATA.map((e) => ({ ...e, id: e.key }));

  const catalogMap = new Map();
  catalog.forEach((ex) => catalogMap.set(ex.id || ex.key, ex));

  const targetMinutes = Number(profile.sessionMinutes) || 60;
  const isCautionMode = detectLowerLimbCaution(profile);
  const primaryDiscipline = profile.disciplines?.[0] || 'bodybuilding';
  const primaryStyle = profile.styles?.[primaryDiscipline] || primaryDiscipline;

  const skeleton = buildWeeklyWorkoutSkeleton({
    profile,
    allowedExercises: catalog,
    durationMin: targetMinutes,
  });
  const sessionsList = Array.isArray(plan.sessions) ? plan.sessions : [];

  const sessionsResult = [];
  let totalTimeScore = 0;
  let totalRequiredSlots = 0;
  let totalCoveredSlots = 0;
  let safetyViolationsCount = 0;
  let bannedMainsCount = 0;
  let formatDeductions = 0;

  const sessionMainSets = [];
  const sessionTitles = [];

  for (let sIdx = 0; sIdx < sessionsList.length; sIdx++) {
    const session = sessionsList[sIdx];
    const sessionNum = sIdx + 1;
    const title = (session.title || `جلسه ${sessionNum}`).trim();
    sessionTitles.push(title);

    const warmup = Array.isArray(session.warmup) ? session.warmup : [];
    const main = Array.isArray(session.main) ? session.main : [];
    const cooldown = Array.isArray(session.cooldown) ? session.cooldown : [];

    const sessionIssues = [];

    // 1. Time estimation
    const estSec = estimateSessionSeconds(
      { warmup, main, cooldown },
      catalogMap,
      { location: profile.location || 'gym' }
    );
    const estMin = Math.round(estSec / 60);
    const fillPct = Math.round((estMin / targetMinutes) * 100);

    const isYogaOrMobility =
      primaryStyle === 'yoga_basic' || primaryStyle === 'stretching' || primaryStyle === 'mobility';
    const floorPct = isYogaOrMobility ? 65 : 70;

    // Per-session time scoring (max 20 / sessionCount)
    const perSessionMaxTime = 20 / (sessionsList.length || 1);
    if (fillPct >= floorPct && fillPct <= 110) {
      totalTimeScore += perSessionMaxTime;
    } else if (fillPct >= floorPct - 10 && fillPct < floorPct) {
      totalTimeScore += perSessionMaxTime * 0.6;
      sessionIssues.push(`زمان تخمینی (${estMin} دقیقه - ${fillPct}%) کمی کمتر از حداقل ${floorPct}٪ است.`);
    } else if (fillPct > 110 && fillPct <= 125) {
      totalTimeScore += perSessionMaxTime * 0.7;
      sessionIssues.push(`زمان تخمینی (${estMin} دقیقه - ${fillPct}%) کمی بیش از بودجه است.`);
    } else {
      sessionIssues.push(`زمان تخمینی (${estMin} دقیقه - ${fillPct}%) خارج از بازه استاندارد است.`);
    }

    // 2. Safety & Impact
    const sessionImpacts = { low: 0, moderate: 0, high: 0 };
    const allItems = [...warmup, ...main, ...cooldown];
    for (const item of allItems) {
      const cat = catalogMap.get(item.exerciseId);
      if (cat) {
        const impact = classifyImpact(cat);
        sessionImpacts[impact] = (sessionImpacts[impact] || 0) + 1;
        if (isCautionMode && impact === 'high') {
          safetyViolationsCount++;
          sessionIssues.push(`حرکت پربرخورد "${cat.name || item.exerciseId}" با وضعیت آسیب ناسازگار است.`);
        }
      }
    }

    // 3. Style banned mains
    const bannedSet = new Set(BANNED_MAINS_BY_STYLE[primaryStyle] || []);
    for (const item of main) {
      if (bannedSet.has(item.exerciseId)) {
        bannedMainsCount++;
        sessionIssues.push(`حرکت "${item.exerciseId}" برای سبک ${primaryStyle} غیرمجاز است.`);
      }
    }

    // 4. Skeleton coverage
    const skelSession = skeleton.sessions?.[sIdx];
    const reqSlots = skelSession?.slots?.main || [];
    let sessionReqSlots = 0;
    let sessionCovSlots = 0;
    const missingSlotNames = [];

    for (const slot of reqSlots) {
      if (!slot.subTarget && !slot.muscle) continue;
      if (!slot.candidates || slot.candidates.length === 0) continue;

      sessionReqSlots++;
      const hasCover = main.some((m) => {
        const cat = catalogMap.get(m.exerciseId);
        if (!cat) return false;

        if (slot.subTarget) {
          const key = (cat.key || cat.id || '').toLowerCase();
          const muscle = (cat.primaryMuscle || '').toLowerCase();
          if (slot.subTarget === 'leg_extension' && key.includes('extension')) return true;
          if (slot.subTarget === 'leg_curl' && key.includes('curl')) return true;
          if (
            slot.subTarget === 'traps_shrug' &&
            (key.includes('shrug') || (muscle === 'shoulders' && cat.pattern === 'pull'))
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
          if (slot.muscle === 'full_body') return true;
          if (cat.primaryMuscle === slot.muscle) return true;
          if (slot.muscle === 'glutes' && (cat.primaryMuscle === 'legs' || cat.primaryMuscle === 'glutes'))
            return true;
          if (slot.muscle === 'legs' && (cat.primaryMuscle === 'legs' || cat.primaryMuscle === 'glutes'))
            return true;
        }

        return false;
      });

      if (hasCover) {
        sessionCovSlots++;
      } else {
        missingSlotNames.push(slot.subTarget || slot.muscle);
      }
    }

    totalRequiredSlots += sessionReqSlots;
    totalCoveredSlots += sessionCovSlots;

    if (missingSlotNames.length > 0) {
      sessionIssues.push(`جایگاه‌های پوشش‌داده‌نشده اسکلت: ${missingSlotNames.join(', ')}`);
    }

    // 5. Structure & warm-up / cool-down
    if (warmup.length < 2 || warmup.length > 3) formatDeductions += 0.5;
    if (cooldown.length < 1 || cooldown.length > 3) formatDeductions += 0.5;

    const mainIds = main.map((m) => m.exerciseId);
    sessionMainSets.push(new Set(mainIds));

    sessionsResult.push({
      sessionNumber: sessionNum,
      title,
      targetMinutes,
      estimatedMinutes: estMin,
      fillPercentage: fillPct,
      mainCount: main.length,
      warmupCount: warmup.length,
      cooldownCount: cooldown.length,
      impactCounts: sessionImpacts,
      skeletonCoverage: {
        required: sessionReqSlots,
        covered: sessionCovSlots,
        missing: missingSlotNames,
      },
      issues: sessionIssues,
    });
  }

  // Clone check & title duplicates
  const cloneViolations = [];
  const repPolicy = REPETITION_POLICY_BY_STYLE[primaryStyle] || 'single_occurrence';
  for (let a = 0; a < sessionMainSets.length; a++) {
    for (let b = a + 1; b < sessionMainSets.length; b++) {
      const setA = sessionMainSets[a];
      const setB = sessionMainSets[b];
      if (setA.size === 0 || setB.size === 0) continue;

      let overlapCount = 0;
      for (const id of setA) {
        if (setB.has(id)) overlapCount++;
      }

      if (repPolicy === 'single_occurrence' && overlapCount > 0) {
        cloneViolations.push(`تکرار حرکات بین جلسه ${a + 1} و ${b + 1} (${overlapCount} حرکت مشترک)`);
      } else if (repPolicy === 'circuit_variation_40_pct') {
        const ratio = overlapCount / Math.min(setA.size, setB.size);
        if (ratio > 0.6) {
          cloneViolations.push(`هم‌پوشانی بیش از ۶۰٪ بین جلسه ${a + 1} و ${b + 1}`);
        }
      } else if (repPolicy === 'distinct_poses') {
        for (const id of setA) {
          if (setB.has(id) && !UNIVERSAL_EXEMPT_POSES.has(id)) {
            cloneViolations.push(`وضعیت یوگا "${id}" بین جلسه ${a + 1} و ${b + 1} تکرار شده است.`);
          }
        }
      }
    }
  }

  // Duplicate titles check
  const duplicateTitles = [];
  const seenTitles = new Set();
  for (const t of sessionTitles) {
    if (seenTitles.has(t.toLowerCase())) {
      duplicateTitles.push(t);
    }
    seenTitles.add(t.toLowerCase());
  }

  // Final scoring (0-100)
  const earnedTimeScore = Math.min(20, Math.max(0, Math.round(totalTimeScore)));
  const coverageRatio = totalRequiredSlots > 0 ? totalCoveredSlots / totalRequiredSlots : 1;
  const earnedCoverageScore = Math.min(25, Math.max(0, Math.round(coverageRatio * 25)));

  let earnedSafetyScore = 25;
  if (safetyViolationsCount > 0) earnedSafetyScore = 0; // high impact in caution mode breaks safety completely

  let earnedVarietyScore = 15;
  earnedVarietyScore -= duplicateTitles.length * 3;
  earnedVarietyScore -= cloneViolations.length * 4;
  earnedVarietyScore = Math.min(15, Math.max(0, earnedVarietyScore));

  let earnedStyleFitScore = 15;
  earnedStyleFitScore -= bannedMainsCount * 5;
  earnedStyleFitScore -= Math.round(formatDeductions);
  earnedStyleFitScore = Math.min(15, Math.max(0, earnedStyleFitScore));

  const overallScore =
    earnedTimeScore +
    earnedCoverageScore +
    earnedSafetyScore +
    earnedVarietyScore +
    earnedStyleFitScore;

  return {
    summary: {
      overallScore,
      breakdown: {
        timeFill: { score: earnedTimeScore, max: 20 },
        skeletonCoverage: { score: earnedCoverageScore, max: 25 },
        safety: { score: earnedSafetyScore, max: 25 },
        variety: { score: earnedVarietyScore, max: 15 },
        styleFit: { score: earnedStyleFitScore, max: 15 },
      },
    },
    profileSummary: {
      disciplines: profile.disciplines,
      primaryStyle,
      daysPerWeek: profile.daysPerWeek,
      sessionMinutes: targetMinutes,
      cautionMode: isCautionMode,
      injuryAreas: profile.injuryAreas,
    },
    sessions: sessionsResult,
    weekly: {
      duplicateTitles,
      cloneViolations,
      safetyViolationsCount,
      bannedMainsCount,
    },
  };
}

export function formatWorkoutEvaluationReport(result) {
  const lines = [];
  lines.push('================================================================');
  lines.push('              FITSHO WORKOUT PLAN EVALUATION REPORT             ');
  lines.push('================================================================');
  lines.push(`Overall Score: ${result.summary.overallScore}/100`);
  lines.push('');
  lines.push('Score Breakdown:');
  const b = result.summary.breakdown;
  lines.push(`  - Time Fill (70-110%):         ${b.timeFill.score}/${b.timeFill.max}`);
  lines.push(`  - Skeleton & Slot Coverage:    ${b.skeletonCoverage.score}/${b.skeletonCoverage.max}`);
  lines.push(`  - Injury & Impact Safety:      ${b.safety.score}/${b.safety.max}`);
  lines.push(`  - Variety & Title Uniqueness:  ${b.variety.score}/${b.variety.max}`);
  lines.push(`  - Style Fit & Structure:       ${b.styleFit.score}/${b.styleFit.max}`);
  lines.push('');
  lines.push('Profile:');
  lines.push(`  - Style: ${result.profileSummary.primaryStyle} (${result.profileSummary.disciplines.join(', ')})`);
  lines.push(`  - Schedule: ${result.profileSummary.daysPerWeek} days × ${result.profileSummary.sessionMinutes} min`);
  lines.push(`  - Caution Mode: ${result.profileSummary.cautionMode ? 'ACTIVE (No high-impact work)' : 'INACTIVE'}`);
  lines.push('');
  lines.push('Session Evaluation:');
  for (const s of result.sessions) {
    lines.push(`  [Session ${s.sessionNumber}] ${s.title}`);
    lines.push(`    - Estimated Time: ${s.estimatedMinutes} min / Budget: ${s.targetMinutes} min (${s.fillPercentage}%)`);
    lines.push(`    - Exercises: ${s.mainCount} main, ${s.warmupCount} warmup, ${s.cooldownCount} cooldown`);
    lines.push(`    - Skeleton Coverage: ${s.skeletonCoverage.covered}/${s.skeletonCoverage.required} slots covered`);
    if (s.issues.length > 0) {
      lines.push(`    - Issues: ${s.issues.join(' | ')}`);
    }
  }

  if (result.weekly.duplicateTitles.length > 0) {
    lines.push('');
    lines.push(`Duplicate Titles: ${result.weekly.duplicateTitles.join(', ')}`);
  }
  if (result.weekly.cloneViolations.length > 0) {
    lines.push('');
    lines.push(`Clone Violations: ${result.weekly.cloneViolations.join('; ')}`);
  }
  lines.push('================================================================');
  return lines.join('\n');
}

// CLI Execution
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node scripts/evaluateWorkoutPlan.js <fixture.json>');
    console.error('   or: node scripts/evaluateWorkoutPlan.js <profile.json> <plan.json>');
    process.exit(1);
  }

  let profile;
  let plan;

  if (args.length === 1) {
    const fixture = JSON.parse(fs.readFileSync(args[0], 'utf8'));
    profile = fixture.profile;
    plan = fixture.plan;
  } else {
    profile = JSON.parse(fs.readFileSync(args[0], 'utf8'));
    plan = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  }

  const result = evaluateWorkoutPlan(profile, plan);
  console.log(formatWorkoutEvaluationReport(result));
}
