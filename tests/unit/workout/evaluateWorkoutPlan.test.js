import fs from 'fs';
import path from 'path';
import { evaluateWorkoutPlan, formatWorkoutEvaluationReport } from '../../../scripts/evaluateWorkoutPlan.js';

describe('evaluateWorkoutPlan Offline Evaluator', () => {
  const loadFixture = (filename) => {
    const filePath = path.resolve('tests/fixtures/workoutPlanSamples', filename);
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  };

  it('evaluates Test 1 (advanced bodybuilding 90m) with realistic duration fill >= 70%', () => {
    const { profile, plan } = loadFixture('test1_bodybuilding_90min.json');
    const result = evaluateWorkoutPlan(profile, plan);

    expect(result.summary.overallScore).toBeGreaterThanOrEqual(90);
    expect(result.summary.breakdown.timeFill.score).toBe(20);
    expect(result.summary.breakdown.safety.score).toBe(25);

    // Every session estimated duration should reach >= 70% of 90 min (>= 63 min)
    result.sessions.forEach((s) => {
      expect(s.fillPercentage).toBeGreaterThanOrEqual(70);
      expect(s.estimatedMinutes).toBeGreaterThanOrEqual(63);
    });

    const report = formatWorkoutEvaluationReport(result);
    expect(report).toContain('Overall Score:');
    expect(report).toContain('Session 1');
  });

  it('evaluates Test 2 (knee+hip caution HIIT) and flags impact, banned mains, and clone violations', () => {
    const { profile, plan } = loadFixture('test2_knee_hip_hiit_60min.json');
    const result = evaluateWorkoutPlan(profile, plan);

    // Safety should be 0 due to mountain climbers and shadow boxing in caution mode
    expect(result.summary.breakdown.safety.score).toBe(0);
    expect(result.weekly.safetyViolationsCount).toBeGreaterThan(0);

    // Style fit should be penalized due to brisk_walking in HIIT
    expect(result.weekly.bannedMainsCount).toBeGreaterThan(0);

    // Duplicate titles should be flagged
    expect(result.weekly.duplicateTitles.length).toBeGreaterThan(0);

    // Cloned sessions should be flagged
    expect(result.weekly.cloneViolations.length).toBeGreaterThan(0);

    const report = formatWorkoutEvaluationReport(result);
    expect(report).toContain('Caution Mode: ACTIVE');
    expect(report).toContain('Duplicate Titles:');
  });

  it('evaluates Test 3 (yoga + LISS) and flags underfilled yoga sessions and repeated poses', () => {
    const { profile, plan } = loadFixture('test3_yoga_liss_60min.json');
    const result = evaluateWorkoutPlan(profile, plan);

    // Yoga sessions (sessions 2 & 4) should be flagged as underfilled (< 65% of 60m)
    const yogaSessions = [result.sessions[1], result.sessions[3]];
    yogaSessions.forEach((s) => {
      expect(s.fillPercentage).toBeLessThan(65);
      expect(s.issues.some((i) => i.includes('کمتر از حداقل'))).toBe(true);
    });

    // Poses repeated across sessions flagged in cloneViolations
    expect(result.weekly.cloneViolations.length).toBeGreaterThan(0);
  });
});
