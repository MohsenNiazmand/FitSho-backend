import fs from 'fs';
import { evaluateDietPlan, formatEvaluationReport } from '../../../scripts/evaluateDietPlan.js';

function loadFixture(filename) {
  const fileUrl = new URL(`../../fixtures/dietPlanSamples/${filename}`, import.meta.url);
  return JSON.parse(fs.readFileSync(fileUrl, 'utf8'));
}

describe('evaluateDietPlan offline evaluator', () => {
  const user1Profile = loadFixture('user1_profile.json');
  const user1Plan = loadFixture('user1_plan.json');

  const user2Profile = loadFixture('user2_profile.json');
  const user2Plan = loadFixture('user2_plan.json');

  const user3Profile = loadFixture('user3_profile.json');
  const user3Plan = loadFixture('user3_plan.json');

  it('evaluates User 1 plan and flags dinner macro mismatch, low protein, and rice repetition', () => {
    const result = evaluateDietPlan(user1Profile, user1Plan);

    expect(result).toBeDefined();
    expect(result.summary.overallScore).toBeGreaterThan(0);
    expect(result.profileSummary.dailyCalorieTarget).toBe(2317);
    expect(result.profileSummary.safetyFloor).toBe(1500);

    // 1. Dinner macro mismatch on Saturday (stated 747 vs derived 635)
    const sat = result.days.find((d) => d.day === 'saturday');
    expect(sat).toBeDefined();
    expect(sat.issues.some((iss) => iss.includes('وعده dinner') && iss.includes('۱۵٪ تفاوت دارد'))).toBe(true);

    // 2. Protein below target range (103-118g vs ~141-176g target)
    expect(sat.issues.some((iss) => iss.includes('پروتئین روز') && iss.includes('خارج از محدوده هدف'))).toBe(true);

    // 3. Rice used every single day (7 days in lunch/dinner): counted, but not flagged
    // because rice is the Iranian staple (limit 7 days).
    expect(result.weekly.stapleFrequency.rice).toBe(7);
    expect(result.weekly.varietyIssues.some((iss) => iss.includes('ماده اصلی "برنج"'))).toBe(false);

    // 4. Brown rice used in traditional chelo dish
    expect(result.weekly.varietyIssues.some((iss) => iss.includes('برنج قهوه‌ای'))).toBe(true);
  });

  it('evaluates User 2 plan and flags duplicate meal titles and staple over-use', () => {
    const result = evaluateDietPlan(user2Profile, user2Plan);

    expect(result).toBeDefined();
    expect(result.profileSummary.dailyCalorieTarget).toBe(1831);
    expect(result.profileSummary.safetyFloor).toBe(1200);

    // Flags duplicate meal titles (e.g. "ماست و خیار با نان")
    expect(result.weekly.duplicateTitles.length).toBeGreaterThan(0);
    expect(result.weekly.duplicateTitles).toContain('ماست و خیار با نان');

    // Rice used 7 days
    expect(result.weekly.stapleFrequency.rice).toBe(7);
  });

  it('evaluates User 3 plan and flags -18% calorie deficit below target and safety floor violation', () => {
    const result = evaluateDietPlan(user3Profile, user3Plan);

    expect(result).toBeDefined();
    expect(result.profileSummary.dailyCalorieTarget).toBe(1534);
    expect(result.profileSummary.safetyFloor).toBe(1500);

    // Calorie adherence is 0 because all days are ~18-20% below target
    expect(result.summary.breakdown.calorieAdherence.score).toBe(0);

    // Safety floor failure drops safety score to 0
    expect(result.summary.breakdown.goalFitAndProteinSafety.score).toBe(0);

    // Every day flags safety floor and calorie deviation > 15%
    for (const day of result.days) {
      expect(day.issues.some((iss) => iss.includes('کمتر از کف ایمنی (1500)'))).toBe(true);
      expect(day.issues.some((iss) => iss.includes('انحراف کالری روز') && iss.includes('بیشتر از ۱۵٪'))).toBe(true);
    }

    // Heavy penalty on overall score
    expect(result.summary.overallScore).toBeLessThan(50);
  });

  it('formats evaluation report as readable text', () => {
    const result = evaluateDietPlan(user1Profile, user1Plan);
    const report = formatEvaluationReport(result);

    expect(typeof report).toBe('string');
    expect(report).toContain('FITSHO DIET PLAN EVALUATION REPORT');
    expect(report).toContain('Overall Score:');
    expect(report).toContain('[SATURDAY]');
    expect(report).toContain('Weekly Variety & Quality Checks:');
  });

  it('throws an error if profile or plan is missing', () => {
    expect(() => evaluateDietPlan(null, user1Plan)).toThrow('Both profile and plan are required');
    expect(() => evaluateDietPlan(user1Profile, null)).toThrow('Both profile and plan are required');
  });
});
