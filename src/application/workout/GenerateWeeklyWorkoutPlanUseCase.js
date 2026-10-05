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
import { validateAndNormalizeWorkoutPlan } from './workoutPlanValidator.js';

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

    // 6. Build prompt & call AI client with single retry
    const { systemPrompt, userPrompt } = this.workoutPlanPromptBuilder.build({
      dietProfile,
      workoutProfile,
      allowedExercises,
    });

    let normalizedPlan;
    const MAX_ATTEMPTS = 2;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const rawPlan = await this.workoutPlanAiClient.generate({
          system: systemPrompt,
          user: userPrompt,
          maxRetries: 0,
        });

        normalizedPlan = validateAndNormalizeWorkoutPlan({
          rawPlan,
          workoutProfile,
          allowedExercises,
        });

        break;
      } catch (error) {
        const isRetryable =
          error instanceof ExternalServiceError &&
          error.message !== 'AI API key is not configured';

        if (attempt < MAX_ATTEMPTS && isRetryable) {
          console.warn(
            `[GenerateWeeklyWorkoutPlanUseCase] Attempt ${attempt} failed (${error.message}). Retrying once...`
          );
          continue;
        }

        throw error;
      }
    }

    // 8. Profile Snapshot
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

    // 9. Consume quota, archive previous active plan & save new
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
