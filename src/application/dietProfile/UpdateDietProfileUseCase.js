import { ValidationError, NotFoundError } from '../../domain/errors/AppError.js';
import { PersianTextGuard } from '../shared/PersianTextGuard.js';
import { DietProfileOptionsService } from './DietProfileOptionsService.js';
import { computeBmi, formatDietProfileForApi } from './formatDietProfileForApi.js';
import {
  AGE_MAX,
  AGE_MIN,
  DIET_TEXT_MAX_LENGTH,
  HEIGHT_CM_MAX,
  HEIGHT_CM_MIN,
  WEIGHT_KG_MAX,
  WEIGHT_KG_MIN,
} from './dietProfileOptionsConfig.js';
import { getSafetyFloor } from '../dietPlan/dietNutritionTargets.js';

export class UpdateDietProfileUseCase {
  constructor(
    dietProfileRepository,
    dietProfileOptionsService = new DietProfileOptionsService(),
    persianTextGuard = new PersianTextGuard(),
    userRepository = null,
    usageQuotaRepository = null
  ) {
    this.dietProfileRepository = dietProfileRepository;
    this.dietProfileOptionsService = dietProfileOptionsService;
    this.persianTextGuard = persianTextGuard;
    this.userRepository = userRepository;
    this.usageQuotaRepository = usageQuotaRepository;
  }

  async execute(userId, input, context = {}) {
    let user = context.user ?? null;
    if (!user && this.userRepository) {
      user = await this.userRepository.findById(userId);
    }

    const oldProfile = await this.dietProfileRepository.findByUserId(userId);
    const validated = this._validate(input, user);

    const bmi = computeBmi(validated.weightKg, validated.heightCm);
    const dailyCalorieTarget = this._calculateCalorieTarget(validated);

    let quotaOverrides = {};
    if (!oldProfile && this.usageQuotaRepository) {
      const mobile =
        user?.mobileNumber ??
        user?.mobile ??
        (this.userRepository ? (await this.userRepository.findById(userId))?.mobile : null);

      if (mobile) {
        const existingQuota = await this.usageQuotaRepository.findByMobile(mobile);
        if (existingQuota) {
          quotaOverrides = {
            fullDietGenerationsCount: existingQuota.fullDietGenerationsCount ?? 0,
            lastFullDietGenerationAt: existingQuota.lastFullDietGenerationAt ?? null,
            dailyMealSwapsCount: existingQuota.dailyMealSwapsCount ?? 0,
            lastMealSwapAt: existingQuota.lastMealSwapAt ?? null,
          };
        }
      }
    }

    const data = {
      ...validated,
      ...quotaOverrides,
      bmi,
      dailyCalorieTarget,
    };

    const saved = await this.dietProfileRepository.upsert(userId, data);

    let shouldRegeneratePlan = false;
    if (oldProfile) {
      if (
        oldProfile.weightKg !== saved.weightKg ||
        oldProfile.goal !== saved.goal ||
        oldProfile.activityLevel !== saved.activityLevel
      ) {
        shouldRegeneratePlan = true;
      }
    }

    return {
      ...formatDietProfileForApi(saved),
      shouldRegeneratePlan,
    };
  }

  _calculateCalorieTarget(data) {
    const { age, heightCm, weightKg, gender, activityLevel, goal } = data;

    // BMR Mifflin-St Jeor
    let bmr;
    if (gender === 'male') {
      bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    } else {
      bmr = 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
    }

    const multipliers = {
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      active: 1.725,
      very_active: 1.9,
    };
    const multiplier = multipliers[activityLevel] || 1.2;
    const tdee = bmr * multiplier;

    const bmi = weightKg / ((heightCm / 100) * (heightCm / 100));

    let target = tdee;
    if (goal === 'weight_loss') {
      target = tdee - 500;
    } else if (goal === 'fitness') {
      target = bmi > 25 ? tdee - 500 : tdee;
    } else if (goal === 'maintenance') {
      target = tdee;
    } else if (goal === 'muscle_gain') {
      target = tdee + 300;
    } else if (goal === 'weight_gain') {
      target = tdee + 500;
    }

    target = Math.max(target, getSafetyFloor(gender));

    return Math.round(target);
  }

  _validate(input, user) {
    const {
      age,
      heightCm,
      weightKg,
      gender,
      job,
      goal,
      goalNotes,
      activityLevel,
      doesExercise,
      exerciseType,
      exerciseDaysPerWeek,
      dietaryPreferences = [],
      allergiesNotes,
    } = input ?? {};

    if (!Number.isInteger(age) || age < AGE_MIN || age > AGE_MAX) {
      throw new ValidationError(`age must be an integer between ${AGE_MIN} and ${AGE_MAX}`);
    }

    if (!Number.isInteger(heightCm) || heightCm < HEIGHT_CM_MIN || heightCm > HEIGHT_CM_MAX) {
      throw new ValidationError(
        `heightCm must be an integer between ${HEIGHT_CM_MIN} and ${HEIGHT_CM_MAX}`
      );
    }

    if (typeof weightKg !== 'number' || weightKg < WEIGHT_KG_MIN || weightKg > WEIGHT_KG_MAX) {
      throw new ValidationError(
        `weightKg must be a number between ${WEIGHT_KG_MIN} and ${WEIGHT_KG_MAX}`
      );
    }

    if (!this.dietProfileOptionsService.getGenderById(gender)) {
      throw new ValidationError('gender must be male or female');
    }

    if (!this.dietProfileOptionsService.getGoalById(goal)) {
      throw new ValidationError('goal is invalid');
    }

    if (!this.dietProfileOptionsService.getActivityLevelById(activityLevel)) {
      throw new ValidationError('activityLevel is invalid');
    }

    if (typeof doesExercise !== 'boolean') {
      throw new ValidationError('doesExercise must be a boolean');
    }

    this._validateOptionalPersianText(job, 'job');
    this._validateOptionalPersianText(goalNotes, 'goalNotes');
    this._validateOptionalPersianText(allergiesNotes, 'allergiesNotes');

    if (!Array.isArray(dietaryPreferences)) {
      throw new ValidationError('dietaryPreferences must be an array of strings');
    }

    if (!dietaryPreferences.every((item) => typeof item === 'string')) {
      throw new ValidationError('dietaryPreferences must contain only strings');
    }

    for (const preferenceId of dietaryPreferences) {
      if (!this.dietProfileOptionsService.getDietaryPreferenceById(preferenceId)) {
        throw new ValidationError(`dietary preference is invalid: ${preferenceId}`);
      }

      if (!this.dietProfileOptionsService.isDietaryPreferenceAvailable(preferenceId, user)) {
        throw new ValidationError(`dietary preference is not available: ${preferenceId}`);
      }
    }

    let normalizedExerciseType = null;
    let normalizedExerciseDays = null;

    if (doesExercise) {
      if (typeof exerciseType !== 'string' || exerciseType.trim().length === 0) {
        throw new ValidationError('exerciseType is required when doesExercise is true');
      }

      this.persianTextGuard.validate([exerciseType.trim()]);
      normalizedExerciseType = exerciseType.trim();

      if (
        !Number.isInteger(exerciseDaysPerWeek) ||
        exerciseDaysPerWeek < 1 ||
        exerciseDaysPerWeek > 7
      ) {
        throw new ValidationError('exerciseDaysPerWeek must be an integer between 1 and 7');
      }

      normalizedExerciseDays = exerciseDaysPerWeek;
    } else if (exerciseType !== undefined && exerciseType !== null && exerciseType !== '') {
      throw new ValidationError('exerciseType must be omitted when doesExercise is false');
    } else if (exerciseDaysPerWeek !== undefined && exerciseDaysPerWeek !== null) {
      throw new ValidationError('exerciseDaysPerWeek must be omitted when doesExercise is false');
    }

    return {
      age,
      heightCm,
      weightKg,
      gender,
      job: typeof job === 'string' && job.trim().length > 0 ? job.trim() : null,
      goal,
      goalNotes:
        typeof goalNotes === 'string' && goalNotes.trim().length > 0 ? goalNotes.trim() : null,
      activityLevel,
      doesExercise,
      exerciseType: normalizedExerciseType,
      exerciseDaysPerWeek: normalizedExerciseDays,
      dietaryPreferences,
      allergiesNotes:
        typeof allergiesNotes === 'string' && allergiesNotes.trim().length > 0
          ? allergiesNotes.trim()
          : null,
    };
  }

  _validateOptionalPersianText(value, fieldName) {
    if (value === undefined || value === null || value === '') {
      return;
    }

    if (typeof value !== 'string') {
      throw new ValidationError(`${fieldName} must be a string`);
    }

    const trimmed = value.trim();
    if (trimmed.length > DIET_TEXT_MAX_LENGTH) {
      throw new ValidationError(`${fieldName} must be at most ${DIET_TEXT_MAX_LENGTH} characters`);
    }

    this.persianTextGuard.validate([trimmed]);
  }
}

export class GetDietProfileUseCase {
  constructor(dietProfileRepository) {
    this.dietProfileRepository = dietProfileRepository;
  }

  async execute(userId) {
    const profile = await this.dietProfileRepository.findByUserId(userId);

    if (!profile) {
      throw new NotFoundError('Diet profile not found');
    }

    return formatDietProfileForApi(profile);
  }
}
