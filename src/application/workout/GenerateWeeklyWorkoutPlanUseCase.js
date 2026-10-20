import {
  MedicalReferralRequiredError,
  ValidationError,
  ExternalServiceError,
} from '../../domain/errors/AppError.js';
import { WorkoutRateLimitService } from '../rateLimit/WorkoutRateLimitService.js';
import { WorkoutOptionsService } from './WorkoutOptionsService.js';
import { WorkoutPlanPromptBuilder } from './WorkoutPlanPromptBuilder.js';
import { filterCatalog } from './exerciseFilter.js';
import { formatWorkoutPlanForApi } from './formatWorkoutPlanForApi.js';
import { validateWorkoutPlan } from './workoutPlanValidator.js';
import { buildWeeklyWorkoutSkeleton } from './workoutWeeklySkeleton.js';
import { applyWorkoutPlanFallbackCompletion } from './workoutPlanFallbackCompletion.js';

export class GenerateWeeklyWorkoutPlanUseCase {
  constructor(
    workoutPlanRepository,
    workoutProfileRepository,
    dietProfileRepository,
    workoutPlanAiClient,
    workoutRateLimitService = new WorkoutRateLimitService(),
    workoutOptionsService = new WorkoutOptionsService(),
    workoutPlanPromptBuilder = new WorkoutPlanPromptBuilder()
  ) {
    this.workoutPlanRepository = workoutPlanRepository;
    this.workoutProfileRepository = workoutProfileRepository;
    this.dietProfileRepository = dietProfileRepository;
    this.workoutPlanAiClient = workoutPlanAiClient;
    this.workoutRateLimitService = workoutRateLimitService;
    this.workoutOptionsService = workoutOptionsService;
    this.workoutPlanPromptBuilder = workoutPlanPromptBuilder;
  }

  async execute(userId) {
    // 1. Check DietProfile
    const dietProfile = await this.dietProfileRepository.findByUserId(userId);
    if (!dietProfile) {
      throw new ValidationError('Complete your diet profile first');
    }

    // 2. Check WorkoutProfile
    const workoutProfile = await this.workoutProfileRepository.findByUserId(userId);
    if (!workoutProfile) {
      throw new ValidationError('Complete your workout profile first');
    }

    // 3. Medical Referral Check
    this._checkMedicalReferral(workoutProfile);

    // 4. Rate limit check only — quota is consumed after the AI succeeds
    this.workoutRateLimitService.assertFullGenerationAllowed(workoutProfile);

    // 5. Filter allowed exercises
    const allowedExercises = await filterCatalog(workoutProfile);
    if (!allowedExercises || allowedExercises.length === 0) {
      throw new ValidationError('No exercises available matching your profile criteria');
    }

    // 6. Build deterministic weekly skeleton
    const skeleton = buildWeeklyWorkoutSkeleton({
      profile: workoutProfile,
      allowedExercises,
      durationMin: workoutProfile.sessionMinutes,
    });

    // 7. Build prompt
    const { systemPrompt, userPrompt } = this.workoutPlanPromptBuilder.build({
      dietProfile,
      workoutProfile,
      allowedExercises,
      skeleton,
    });

    // 8. Generate plan with retry logic
    let firstAttempt;
    let firstRawPlan;
    const MAX_INITIAL_ATTEMPTS = 2;

    for (let attempt = 1; attempt <= MAX_INITIAL_ATTEMPTS; attempt++) {
      try {
        firstRawPlan = await this.workoutPlanAiClient.generate({
          system: systemPrompt,
          user: userPrompt,
          maxRetries: 0,
        });

        firstAttempt = this._prepareAttempt(
          firstRawPlan,
          workoutProfile,
          allowedExercises,
          skeleton
        );
        break;
      } catch (error) {
        const isRetryable =
          error instanceof ExternalServiceError &&
          error.message !== 'AI API key is not configured';

        if (attempt < MAX_INITIAL_ATTEMPTS && isRetryable) {
          console.warn(
            `[GenerateWeeklyWorkoutPlanUseCase] Initial attempt ${attempt} failed (${error.message}). Retrying...`
          );
          continue;
        }

        throw error;
      }
    }

    let normalizedPlan;
    if (!firstAttempt.shouldRetry) {
      if (firstAttempt.softIssues.length > 0) {
        console.warn(
          `[GenerateWeeklyWorkoutPlanUseCase] Soft warnings on first attempt:\n${firstAttempt.softIssues.join('\n')}`
        );
      }
      normalizedPlan = firstAttempt.plan;
    } else {
      normalizedPlan = await this._retryOnce({
        systemPrompt,
        userPrompt,
        workoutProfile,
        allowedExercises,
        skeleton,
        firstAttempt,
      });
    }

    // 9. Profile Snapshot
    const profileSnapshot = {
      disciplines: workoutProfile.disciplines,
      styles: workoutProfile.styles,
      primaryGoal: workoutProfile.primaryGoal,
      secondaryGoal: workoutProfile.secondaryGoal,
      level: workoutProfile.level,
      daysPerWeek: workoutProfile.daysPerWeek,
      sessionMinutes: workoutProfile.sessionMinutes,
      location: workoutProfile.location,
      equipment: workoutProfile.equipment,
      injuryAreas: workoutProfile.injuryAreas,
      medicalConditions: workoutProfile.medicalConditions,
      painLevel: workoutProfile.painLevel,
    };

    // 10. Consume quota, archive previous active plan & save new
    await this.workoutRateLimitService.checkAndTrackFullGeneration(
      workoutProfile,
      this.workoutProfileRepository
    );

    await this.workoutPlanRepository.archiveActiveByUserId(userId);

    const savedPlan = await this.workoutPlanRepository.create({
      userId,
      status: 'active',
      profileSnapshot,
      summary: normalizedPlan.summary,
      notes: normalizedPlan.notes,
      sessions: normalizedPlan.sessions,
    });

    const updatedProfile = await this.workoutProfileRepository.findByUserId(userId);
    const limits = this.workoutRateLimitService.calculateCurrentLimits(updatedProfile);

    return {
      ...formatWorkoutPlanForApi(savedPlan),
      remaining_full_generations: limits.remaining_full_generations,
      remaining_exercise_swaps: limits.remaining_exercise_swaps,
    };
  }

  _prepareAttempt(rawPlan, workoutProfile, allowedExercises, skeleton) {
    const plan = rawPlan && typeof rawPlan === 'object' ? structuredClone(rawPlan) : rawPlan;
    const validation = validateWorkoutPlan({
      rawPlan: plan,
      workoutProfile,
      allowedExercises,
      skeleton,
    });

    const hasDuplicateTitles = (p) => {
      if (!p?.sessions) return false;
      const titles = p.sessions.map((s) => (s.title || '').trim().toLowerCase()).filter(Boolean);
      return new Set(titles).size < titles.length;
    };

    const duplicateTitles = hasDuplicateTitles(validation.normalizedPlan);
    const shouldRetry = !validation.hardOk || duplicateTitles;

    return {
      plan: validation.normalizedPlan || plan,
      hardOk: validation.hardOk,
      hardIssues: validation.hardIssues,
      softIssues: validation.softIssues,
      issues: validation.issues,
      hasDuplicateTitles: duplicateTitles,
      shouldRetry,
    };
  }

  async _retryOnce({
    systemPrompt,
    userPrompt,
    workoutProfile,
    allowedExercises,
    skeleton,
    firstAttempt,
  }) {
    const issuesToFix = [...firstAttempt.hardIssues];
    if (firstAttempt.hasDuplicateTitles) {
      issuesToFix.push('عنوان جلسات در طول هفته نباید تکراری باشد؛ برای هر جلسه عنوانی متمایز انتخاب کنید.');
    }

    const retryUserPrompt = `${userPrompt}\n\nنکات اصلاحی برای رفع مشکلات تلاش قبلی:\n${issuesToFix
      .map((i) => `- ${i}`)
      .join('\n')}\nلطفاً تمام موارد فوق را دقیقاً اصلاح و برنامه کامل هفتگی را مجدداً با فرمت JSON تولید کنید.`;

    console.warn(
      `[GenerateWeeklyWorkoutPlanUseCase] Retrying once (hardOk=${firstAttempt.hardOk}). Issues:\n${issuesToFix.join('\n')}`
    );

    let secondAttempt = null;
    let retryError = null;

    try {
      const secondRawPlan = await this.workoutPlanAiClient.generate({
        system: systemPrompt,
        user: retryUserPrompt,
        maxRetries: 0,
      });

      secondAttempt = this._prepareAttempt(
        secondRawPlan,
        workoutProfile,
        allowedExercises,
        skeleton
      );
    } catch (error) {
      retryError = error;
    }

    if (secondAttempt?.hardOk) {
      if (secondAttempt.softIssues.length > 0) {
        console.warn(
          `[GenerateWeeklyWorkoutPlanUseCase] Soft warnings after retry:\n${secondAttempt.softIssues.join('\n')}`
        );
      }
      return secondAttempt.plan;
    }

    // Prefer first plan if it was hard-valid
    if (firstAttempt.hardOk) {
      console.warn(
        `[GenerateWeeklyWorkoutPlanUseCase] Retry ${
          retryError ? `failed (${retryError.message})` : 'did not fix hard issues'
        }; keeping the first plan.`
      );
      return firstAttempt.plan;
    }

    // Fallback completion in code if only underfilled or missing skeleton slots
    if (secondAttempt?.plan) {
      const completed = applyWorkoutPlanFallbackCompletion({
        plan: secondAttempt.plan,
        workoutProfile,
        allowedExercises,
        skeleton,
      });
      if (completed) {
        const reval = validateWorkoutPlan({
          rawPlan: completed,
          workoutProfile,
          allowedExercises,
          skeleton,
        });
        if (reval.hardOk) {
          console.warn('[GenerateWeeklyWorkoutPlanUseCase] Plan completed in code via skeleton shortlists fallback.');
          return reval.normalizedPlan;
        }
      }
    }

    if (firstAttempt.plan) {
      const completed = applyWorkoutPlanFallbackCompletion({
        plan: firstAttempt.plan,
        workoutProfile,
        allowedExercises,
        skeleton,
      });
      if (completed) {
        const reval = validateWorkoutPlan({
          rawPlan: completed,
          workoutProfile,
          allowedExercises,
          skeleton,
        });
        if (reval.hardOk) {
          console.warn('[GenerateWeeklyWorkoutPlanUseCase] Plan completed in code via skeleton shortlists fallback.');
          return reval.normalizedPlan;
        }
      }
    }

    if (retryError && !secondAttempt) {
      throw retryError;
    }

    throw new ExternalServiceError(
      `Generated workout plan failed validation: ${(secondAttempt?.hardIssues ?? firstAttempt.hardIssues).join('; ')}`
    );
  }

  _checkMedicalReferral(profile) {
    if (profile.painLevel >= 7) {
      throw new MedicalReferralRequiredError();
    }

    const medicalConditions = Array.isArray(profile.medicalConditions) ? profile.medicalConditions : [];
    for (const medId of medicalConditions) {
      const medObj = this.workoutOptionsService.getMedicalConditionById(medId);
      if (medObj && medObj.requiresReferral) {
        throw new MedicalReferralRequiredError();
      }
    }
  }
}
