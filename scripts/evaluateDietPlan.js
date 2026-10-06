#!/usr/bin/env node
/**
 * Offline evaluation script for weekly diet plans.
 * Scores a plan against a profile without network or database dependencies.
 *
 * Usage:
 *   node scripts/evaluateDietPlan.js <profile.json> <plan.json>
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { computeBmi } from '../src/application/dietProfile/formatDietProfileForApi.js';
import { calculateProteinRange, getSafetyFloor } from '../src/application/dietPlan/dietNutritionTargets.js';
import { validateDietPlanNumbers, validateDietPlanVariety } from '../src/application/dietPlan/dietPlanValidator.js';
import { DIET_VARIETY_CONFIG } from '../src/application/dietPlan/dietVarietyConfig.js';
import { WEEK_DAYS } from '../src/application/dietPlan/dietPlanConfig.js';

export function evaluateDietPlan(profile, plan) {
  if (!profile || !plan) {
    throw new Error('Both profile and plan are required for evaluation');
  }

  const targetCalories = Number(profile.dailyCalorieTarget) || Number(plan.dailyCalorieTarget) || 2000;
  const userWeight = Number(profile.weightKg) || 70;
  const safetyFloor = getSafetyFloor(profile.gender);
  const bmi = computeBmi(profile.weightKg, profile.heightCm);
  const proteinRange = calculateProteinRange(profile, bmi, targetCalories) || { minG: 70, maxG: 120 };

  // Enabled slots from profile
  const enabledSlots = Object.entries(profile.mealSlots || {})
    .filter(([_, conf]) => conf && conf.enabled)
    .map(([key]) => key);

  let totalCalorieScore = 0;
  let totalMacroScore = 0;
  let totalProteinScore = 0;
  let totalSafetyScore = 10; // lose 10 if any day fails
  let totalFormatScore = 10;

  const daysResult = [];
  const daysList = Array.isArray(plan.days) ? plan.days : [];

  if (daysList.length !== 7) {
    totalFormatScore -= 3;
  }

  let totalMealsEvaluated = 0;
  let mealMacroAccurateCount = 0;

  for (const day of daysList) {
    const dayName = day.day;
    const meals = day.meals || {};

    let dayStatedCalories = 0;
    let dayDerivedCalories = 0;
    let dayProtein = 0;
    let dayCarbs = 0;
    let dayFat = 0;

    const presentSlotKeys = Object.keys(meals);
    const missingSlots = enabledSlots.filter((k) => !presentSlotKeys.includes(k));
    const extraSlots = presentSlotKeys.filter((k) => !enabledSlots.includes(k));

    if (missingSlots.length > 0 || extraSlots.length > 0) {
      totalFormatScore = Math.max(0, totalFormatScore - 1);
    }

    const dayIssues = [];

    for (const [slotKey, meal] of Object.entries(meals)) {
      if (!meal) continue;
      totalMealsEvaluated += 1;

      const p = Number(meal.proteinG) || 0;
      const c = Number(meal.carbsG) || 0;
      const f = Number(meal.fatG) || 0;
      const stated = Number(meal.calories) || 0;
      const derived = Math.round(p * 4 + c * 4 + f * 9);

      if (p <= 0 || c <= 0 || f <= 0 || stated <= 0) {
        totalFormatScore = Math.max(0, totalFormatScore - 0.5);
      }

      const diffPct = Math.abs(stated - derived) / (derived || 1);
      if (diffPct <= 0.05) {
        mealMacroAccurateCount += 1;
      } else if (diffPct <= 0.15) {
        mealMacroAccurateCount += 0.5;
      } else {
        dayIssues.push(`وعده ${slotKey}: کالری اعلامی (${stated}) با حاصل فرمول (${derived}) بیش از ۱۵٪ تفاوت دارد.`);
      }

      dayStatedCalories += stated;
      dayDerivedCalories += derived;
      dayProtein += p;
      dayCarbs += c;
      dayFat += f;
    }

    // Safety floor check
    if (dayDerivedCalories < safetyFloor || dayStatedCalories < safetyFloor) {
      totalSafetyScore = 0;
      dayIssues.push(`کالری روز (${dayDerivedCalories}) کمتر از کف ایمنی (${safetyFloor}) است.`);
    }

    // Calorie adherence check for the day (0 to 20/7 pts)
    const calDiff = Math.abs(dayDerivedCalories - targetCalories) / targetCalories;
    if (calDiff <= 0.05) {
      totalCalorieScore += 20 / 7;
    } else if (calDiff <= 0.10) {
      totalCalorieScore += 14 / 7;
    } else if (calDiff <= 0.15) {
      totalCalorieScore += 7 / 7;
    } else {
      dayIssues.push(`انحراف کالری روز (${Math.round(calDiff * 100)}%) بیشتر از ۱۵٪ است.`);
    }

    // Protein adherence check for the day (0 to 10/7 pts)
    const minProt = proteinRange.minG * 0.9;
    const maxProt = proteinRange.maxG * 1.1;
    if (dayProtein >= minProt && dayProtein <= maxProt) {
      totalProteinScore += 10 / 7;
    } else {
      dayIssues.push(`پروتئین روز (${dayProtein}g) خارج از محدوده هدف (${proteinRange.minG}-${proteinRange.maxG}g) است.`);
    }

    const slotShares = {};
    for (const [slotKey, meal] of Object.entries(meals)) {
      if (meal && dayDerivedCalories > 0) {
        const mealDer = Math.round((Number(meal.proteinG) || 0) * 4 + (Number(meal.carbsG) || 0) * 4 + (Number(meal.fatG) || 0) * 9);
        slotShares[slotKey] = `${Math.round((mealDer / dayDerivedCalories) * 100)}%`;
      }
    }

    daysResult.push({
      day: dayName,
      statedCalories: dayStatedCalories,
      derivedCalories: dayDerivedCalories,
      targetCalories,
      statedVsTargetDiffPct: Math.round(((dayStatedCalories - targetCalories) / targetCalories) * 100),
      derivedVsTargetDiffPct: Math.round(((dayDerivedCalories - targetCalories) / targetCalories) * 100),
      proteinG: dayProtein,
      proteinGPerKg: Number((dayProtein / userWeight).toFixed(2)),
      slotShares,
      missingSlots,
      extraSlots,
      issues: dayIssues,
    });
  }

  // Calorie & macro consistency (max 20)
  totalMacroScore = totalMealsEvaluated > 0
    ? Math.round((mealMacroAccurateCount / totalMealsEvaluated) * 20)
    : 0;

  // Variety & Practicality (max 15)
  const varietyValidation = validateDietPlanVariety(plan);
  let totalVarietyScore = 15;
  const varietyIssues = varietyValidation.issues || [];

  // Deduct based on variety issues
  const duplicateTitles = [];
  const seenTitles = new Map();
  for (const day of daysList) {
    for (const meal of Object.values(day.meals || {})) {
      if (!meal?.title) continue;
      const t = meal.title.trim().toLowerCase();
      if (seenTitles.has(t)) {
        duplicateTitles.push(meal.title);
      } else {
        seenTitles.set(t, true);
      }
    }
  }

  // Count staple frequency in lunch & dinner
  const stapleCounts = {};
  for (const staple of DIET_VARIETY_CONFIG.staples) {
    stapleCounts[staple.id] = 0;
  }
  for (const day of daysList) {
    const mainMeals = [day.meals?.lunch, day.meals?.dinner].filter(Boolean);
    for (const staple of DIET_VARIETY_CONFIG.staples) {
      const usedInDay = mainMeals.some((m) =>
        (m.ingredients || []).some((ing) =>
          staple.keywords.some((kw) => (ing.name || '').includes(kw))
        )
      );
      if (usedInDay) stapleCounts[staple.id] += 1;
    }
  }

  for (const issue of varietyIssues) {
    if (issue.includes('تکرار نام غذا')) totalVarietyScore -= 2;
    else if (issue.includes('محدودیت تنوع هفتگی')) totalVarietyScore -= 2;
    else if (issue.includes('بیش از یک مورد نان')) totalVarietyScore -= 1;
    else if (issue.includes('برنج قهوه‌ای')) totalVarietyScore -= 1;
    else if (issue.includes('وضعیت پخت')) totalVarietyScore -= 0.5;
  }
  totalVarietyScore = Math.max(0, Math.round(totalVarietyScore));

  const earnedAdherence = Math.min(20, Math.round(totalCalorieScore));
  const earnedConsistency = Math.min(20, Math.round(totalMacroScore));
  const earnedSafetyProtein = Math.min(20, Math.round(totalProteinScore + totalSafetyScore));
  const earnedVariety = Math.min(15, Math.max(0, totalVarietyScore));
  const earnedFormat = Math.min(10, Math.max(0, Math.round(totalFormatScore)));

  const baseScore = earnedAdherence + earnedConsistency + earnedSafetyProtein + earnedVariety + earnedFormat;
  const overallScore = Math.min(100, Math.max(0, Math.round((baseScore / 85) * 100)));

  return {
    summary: {
      overallScore,
      baseScore,
      maxBaseScore: 85,
      breakdown: {
        calorieAdherence: { score: earnedAdherence, max: 20 },
        calorieMacroConsistency: { score: earnedConsistency, max: 20 },
        goalFitAndProteinSafety: { score: earnedSafetyProtein, max: 20 },
        varietyAndPracticality: { score: earnedVariety, max: 15 },
        format: { score: earnedFormat, max: 10 },
        localFood: { score: 'n/a', max: 15 },
      },
    },
    profileSummary: {
      dailyCalorieTarget: targetCalories,
      safetyFloor,
      proteinTargetRange: `${proteinRange.minG}-${proteinRange.maxG}g (${(proteinRange.minG / userWeight).toFixed(1)}-${(proteinRange.maxG / userWeight).toFixed(1)} g/kg)`,
      enabledSlots,
    },
    days: daysResult,
    weekly: {
      duplicateTitles,
      stapleFrequency: stapleCounts,
      varietyIssues,
    },
  };
}

export function formatEvaluationReport(result) {
  const lines = [];
  lines.push('================================================================');
  lines.push('               FITSHO DIET PLAN EVALUATION REPORT               ');
  lines.push('================================================================');
  lines.push(`Overall Score: ${result.summary.overallScore}/100 (Base: ${result.summary.baseScore}/85, Local food: n/a)`);
  lines.push('');
  lines.push('Score Breakdown:');
  const b = result.summary.breakdown;
  lines.push(`  - Calorie Adherence:           ${b.calorieAdherence.score}/${b.calorieAdherence.max}`);
  lines.push(`  - Calorie/Macro Consistency:   ${b.calorieMacroConsistency.score}/${b.calorieMacroConsistency.max}`);
  lines.push(`  - Goal Fit & Protein/Safety:   ${b.goalFitAndProteinSafety.score}/${b.goalFitAndProteinSafety.max}`);
  lines.push(`  - Variety & Practicality:      ${b.varietyAndPracticality.score}/${b.varietyAndPracticality.max}`);
  lines.push(`  - Format & Schema:             ${b.format.score}/${b.format.max}`);
  lines.push(`  - Local Food Adherence:        ${b.localFood.score}/${b.localFood.max} (manual review)`);
  lines.push('');
  lines.push('Profile Targets:');
  lines.push(`  - Daily Target: ${result.profileSummary.dailyCalorieTarget} kcal`);
  lines.push(`  - Safety Floor: ${result.profileSummary.safetyFloor} kcal`);
  lines.push(`  - Protein Goal: ${result.profileSummary.proteinTargetRange}`);
  lines.push(`  - Enabled Slots: ${result.profileSummary.enabledSlots.join(', ')}`);
  lines.push('');
  lines.push('----------------------------------------------------------------');
  lines.push('Day-by-Day Analysis:');
  lines.push('----------------------------------------------------------------');

  for (const d of result.days) {
    lines.push(`[${d.day.toUpperCase()}]`);
    lines.push(`  Stated Calories:  ${d.statedCalories} kcal (${d.statedVsTargetDiffPct >= 0 ? '+' : ''}${d.statedVsTargetDiffPct}%)`);
    lines.push(`  Derived Calories: ${d.derivedCalories} kcal (${d.derivedVsTargetDiffPct >= 0 ? '+' : ''}${d.derivedVsTargetDiffPct}%)`);
    lines.push(`  Protein:          ${d.proteinG}g (${d.proteinGPerKg} g/kg)`);
    lines.push(`  Slot Shares:      ${JSON.stringify(d.slotShares)}`);
    if (d.missingSlots.length > 0) lines.push(`  ⚠️ Missing Slots: ${d.missingSlots.join(', ')}`);
    if (d.extraSlots.length > 0) lines.push(`  ⚠️ Extra Slots:   ${d.extraSlots.join(', ')}`);
    if (d.issues.length > 0) {
      lines.push('  Issues:');
      d.issues.forEach((iss) => lines.push(`    - ${iss}`));
    }
    lines.push('');
  }

  lines.push('----------------------------------------------------------------');
  lines.push('Weekly Variety & Quality Checks:');
  lines.push('----------------------------------------------------------------');
  lines.push(`Duplicate Meal Titles: ${result.weekly.duplicateTitles.length > 0 ? result.weekly.duplicateTitles.join(', ') : 'None'}`);
  lines.push('Staple Days in Lunch/Dinner:');
  for (const [stapleId, count] of Object.entries(result.weekly.stapleFrequency)) {
    const alert = count > 3 ? ' ⚠️ (exceeds max 3 days)' : '';
    lines.push(`  - ${stapleId}: ${count} days${alert}`);
  }

  if (result.weekly.varietyIssues.length > 0) {
    lines.push('');
    lines.push(`Soft Variety Warnings (${result.weekly.varietyIssues.length}):`);
    result.weekly.varietyIssues.slice(0, 10).forEach((iss) => lines.push(`  - ${iss}`));
    if (result.weekly.varietyIssues.length > 10) {
      lines.push(`  ... and ${result.weekly.varietyIssues.length - 10} more.`);
    }
  }

  lines.push('================================================================');
  return lines.join('\n');
}

// CLI runner
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const profilePath = process.argv[2];
  const planPath = process.argv[3];

  if (!profilePath || !planPath) {
    console.error('Usage: node scripts/evaluateDietPlan.js <profile.json> <plan.json>');
    process.exit(1);
  }

  try {
    const profileRaw = JSON.parse(fs.readFileSync(path.resolve(profilePath), 'utf8'));
    const planRaw = JSON.parse(fs.readFileSync(path.resolve(planPath), 'utf8'));

    const profile = profileRaw.data || profileRaw;
    const plan = planRaw.data || planRaw;

    const result = evaluateDietPlan(profile, plan);
    console.log(formatEvaluationReport(result));
  } catch (err) {
    console.error('Error running evaluation:', err.message);
    process.exit(1);
  }
}
