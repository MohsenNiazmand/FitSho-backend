import { NotFoundError, ValidationError } from '../../domain/errors/AppError.js';
import { PersianTextGuard } from '../shared/PersianTextGuard.js';
import { WorkoutOptionsService } from './WorkoutOptionsService.js';
import { formatWorkoutProfileForApi } from './formatWorkoutProfileForApi.js';
import { MIN_SESSION_MINUTES, MAX_SESSION_MINUTES } from './workoutOptionsConfig.js';

export class GetWorkoutProfileUseCase {
  constructor(workoutProfileRepository) {
    this.workoutProfileRepository = workoutProfileRepository;
  }

  async execute(userId) {
    const profile = await this.workoutProfileRepository.findByUserId(userId);
    if (!profile) {
      throw new NotFoundError('Workout profile not found');
    }
    return formatWorkoutProfileForApi(profile);
  }
}

export class UpdateWorkoutProfileUseCase {
  constructor(
    workoutProfileRepository,
    dietProfileRepository,
    workoutOptionsService = new WorkoutOptionsService(),
    persianTextGuard = new PersianTextGuard(),
    workoutPlanRepository = null,
    userRepository = null,
    usageQuotaRepository = null
  ) {
    this.workoutProfileRepository = workoutProfileRepository;
    this.dietProfileRepository = dietProfileRepository;
    this.workoutOptionsService = workoutOptionsService;
    this.persianTextGuard = persianTextGuard;
    this.workoutPlanRepository = workoutPlanRepository;
    this.userRepository = userRepository;
    this.usageQuotaRepository = usageQuotaRepository;
  }

  async execute(userId, input, context = {}) {
    // 1. Precondition: DietProfile must exist
    const dietProfile = await this.dietProfileRepository.findByUserId(userId);
    if (!dietProfile) {
      throw new ValidationError('Complete your diet profile first');
    }

    let user = context.user ?? null;
    if (!user && this.userRepository) {
      user = await this.userRepository.findById(userId);
    }

    const oldProfile = await this.workoutProfileRepository.findByUserId(userId);

    // 2. Validate input
    const validated = this._validate(input);

    // 3. Restore usage quota overrides if creating profile for the first time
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
            fullWorkoutGenerationsCount: existingQuota.fullWorkoutGenerationsCount ?? 0,
            lastFullWorkoutGenerationAt: existingQuota.lastFullWorkoutGenerationAt ?? null,
            dailyExerciseSwapsCount: existingQuota.dailyExerciseSwapsCount ?? 0,
            lastExerciseSwapAt: existingQuota.lastExerciseSwapAt ?? null,
          };
        }
      }
    }

    const data = {
      ...validated,
      ...quotaOverrides,
    };

    const saved = await this.workoutProfileRepository.upsert(userId, data);

    // 4. Calculate shouldRegeneratePlan
    let shouldRegeneratePlan = false;
    if (oldProfile && this.workoutPlanRepository) {
      const activePlan = await this.workoutPlanRepository.findActiveByUserId(userId);
      if (activePlan) {
        shouldRegeneratePlan = this._hasPlanAffectingChanges(oldProfile, saved);
      }
    }

    return {
      ...formatWorkoutProfileForApi(saved),
      shouldRegeneratePlan,
    };
  }

  _validate(input) {
    if (!input || typeof input !== 'object') {
      throw new ValidationError('Invalid workout profile payload');
    }

    // Disciplines validation (1-2 unique known ids)
    const { disciplines } = input;
    if (!Array.isArray(disciplines) || disciplines.length < 1 || disciplines.length > 2) {
      throw new ValidationError('Select 1 or 2 unique disciplines');
    }

    const uniqueDisciplines = [...new Set(disciplines)];
    if (uniqueDisciplines.length !== disciplines.length) {
      throw new ValidationError('Disciplines must be unique');
    }

    for (const dId of disciplines) {
      if (!this.workoutOptionsService.getDisciplineById(dId)) {
        throw new ValidationError(`Unknown discipline: ${dId}`);
      }
    }

    // Level validation
    const { level } = input;
    if (!this.workoutOptionsService.getLevelById(level)) {
      throw new ValidationError('Invalid fitness level');
    }

    // Styles validation (exactly 1 style per chosen discipline, level allowed)
    const { styles } = input;
    if (!styles || typeof styles !== 'object' || Array.isArray(styles)) {
      throw new ValidationError('Styles object is required');
    }

    const styleKeys = Object.keys(styles);
    if (
      styleKeys.length !== disciplines.length ||
      !disciplines.every((dId) => styleKeys.includes(dId))
    ) {
      throw new ValidationError('Exactly one style must be specified for each chosen discipline');
    }

    for (const dId of disciplines) {
      const styleId = styles[dId];
      const styleConfig = this.workoutOptionsService.getStyleById(styleId);
      if (!styleConfig || styleConfig.disciplineId !== dId) {
        throw new ValidationError(`Invalid style ${styleId} for discipline ${dId}`);
      }
      if (!styleConfig.levels.includes(level)) {
        throw new ValidationError(
          `Style ${styleConfig.label} is not available for ${level} level`
        );
      }
    }

    // Primary Goal validation (compatible with at least 1 chosen discipline)
    const primaryGoal = input.primaryGoal ?? input.goal;
    const primaryGoalConfig = this.workoutOptionsService.getGoalById(primaryGoal);
    if (!primaryGoalConfig) {
      throw new ValidationError('Primary goal is required and must be valid');
    }

    const isPrimaryCompatible = primaryGoalConfig.compatibleDisciplines.some((dId) =>
      disciplines.includes(dId)
    );
    if (!isPrimaryCompatible) {
      throw new ValidationError('Primary goal is not compatible with the selected disciplines');
    }

    // Secondary Goal validation (optional, must differ from primary, compatible with at least 1 chosen discipline)
    let secondaryGoal = input.secondaryGoal ?? null;
    if (secondaryGoal !== undefined && secondaryGoal !== null && secondaryGoal !== '') {
      if (secondaryGoal === primaryGoal) {
        throw new ValidationError('Secondary goal must differ from primary goal');
      }
      const secondaryGoalConfig = this.workoutOptionsService.getGoalById(secondaryGoal);
      if (!secondaryGoalConfig) {
        throw new ValidationError('Invalid secondary goal');
      }
      const isSecondaryCompatible = secondaryGoalConfig.compatibleDisciplines.some((dId) =>
        disciplines.includes(dId)
      );
      if (!isSecondaryCompatible) {
        throw new ValidationError('Secondary goal is not compatible with the selected disciplines');
      }
    } else {
      secondaryGoal = null;
    }

    // Location validation
    const { location } = input;
    if (location !== 'gym' && location !== 'home') {
      throw new ValidationError('Invalid location. Must be gym or home');
    }

    // Session minutes validation (10 to 180 inclusive)
    const sessionMinutes = Number(input.sessionMinutes);
    if (
      !Number.isInteger(sessionMinutes) ||
      sessionMinutes < MIN_SESSION_MINUTES ||
      sessionMinutes > MAX_SESSION_MINUTES
    ) {
      throw new ValidationError(
        `Session minutes must be an integer between ${MIN_SESSION_MINUTES} and ${MAX_SESSION_MINUTES}`
      );
    }

    // Days per week validation (2-6, and style range if 1 discipline)
    const daysPerWeek = Number(input.daysPerWeek);
    if (!Number.isInteger(daysPerWeek) || daysPerWeek < 2 || daysPerWeek > 6) {
      throw new ValidationError('Days per week must be an integer between 2 and 6');
    }

    if (disciplines.length === 1) {
      const styleId = styles[disciplines[0]];
      const styleConfig = this.workoutOptionsService.getStyleById(styleId);
      if (styleConfig) {
        if (daysPerWeek < styleConfig.minDays || daysPerWeek > styleConfig.maxDays) {
          throw new ValidationError(
            `Selected style requires between ${styleConfig.minDays} and ${styleConfig.maxDays} days per week`
          );
        }
      }
    }

    // Equipment validation
    if (!Array.isArray(input.equipment)) {
      throw new ValidationError('Equipment must be an array');
    }
    const equipment = input.equipment;
    const uniqueEquipment = [...new Set(equipment)];

    const allOptions = this.workoutOptionsService.getOptions();
    const validEquipmentIds = allOptions.equipment.map((eq) => eq.id);

    for (const eqId of uniqueEquipment) {
      if (!validEquipmentIds.includes(eqId)) {
        throw new ValidationError(`Unknown equipment: ${eqId}`);
      }
    }

    // Injury Areas validation (max 2 unique)
    const rawInjuryAreas = input.injuryAreas ?? input.injuries ?? [];
    if (!Array.isArray(rawInjuryAreas)) {
      throw new ValidationError('Injury areas must be an array');
    }
    const uniqueInjuryAreas = [...new Set(rawInjuryAreas)];
    if (uniqueInjuryAreas.length > 2) {
      throw new ValidationError('Maximum two unique injury areas are allowed');
    }

    for (const injId of uniqueInjuryAreas) {
      if (!this.workoutOptionsService.getInjuryAreaById(injId)) {
        throw new ValidationError(`Unknown injury area: ${injId}`);
      }
    }

    // Medical Conditions validation (array, unique)
    const rawMedicalConditions = input.medicalConditions ?? [];
    if (!Array.isArray(rawMedicalConditions)) {
      throw new ValidationError('Medical conditions must be an array');
    }
    const uniqueMedicalConditions = [...new Set(rawMedicalConditions)];

    for (const medId of uniqueMedicalConditions) {
      if (!this.workoutOptionsService.getMedicalConditionById(medId)) {
        throw new ValidationError(`Unknown medical condition: ${medId}`);
      }
    }

    // Pain level validation
    const painLevel = Number(input.painLevel ?? 0);
    if (!Number.isInteger(painLevel) || painLevel < 0 || painLevel > 10) {
      throw new ValidationError('Pain level must be an integer between 0 and 10');
    }

    if (uniqueInjuryAreas.length === 0 && painLevel > 0) {
      throw new ValidationError('Pain level must be 0 when no injury areas are specified');
    }

    // Injury notes validation
    let injuryNotes = input.injuryNotes ? String(input.injuryNotes).trim() : null;
    if (injuryNotes) {
      if (injuryNotes.length > 500) {
        throw new ValidationError('Injury notes must not exceed 500 characters');
      }
      this.persianTextGuard.validate([injuryNotes]);
    } else {
      injuryNotes = null;
    }

    return {
      disciplines: uniqueDisciplines,
      styles,
      primaryGoal,
      secondaryGoal,
      level,
      daysPerWeek,
      sessionMinutes,
      location,
      equipment: uniqueEquipment,
      injuryAreas: uniqueInjuryAreas,
      medicalConditions: uniqueMedicalConditions,
      injuryNotes,
      painLevel,
    };
  }

  _hasPlanAffectingChanges(oldProfile, newProfile) {
    if (
      JSON.stringify(oldProfile.disciplines) !== JSON.stringify(newProfile.disciplines) ||
      JSON.stringify(oldProfile.styles) !== JSON.stringify(newProfile.styles) ||
      oldProfile.primaryGoal !== newProfile.primaryGoal ||
      oldProfile.secondaryGoal !== newProfile.secondaryGoal ||
      oldProfile.level !== newProfile.level ||
      oldProfile.daysPerWeek !== newProfile.daysPerWeek ||
      oldProfile.sessionMinutes !== newProfile.sessionMinutes ||
      oldProfile.location !== newProfile.location ||
      JSON.stringify(oldProfile.equipment) !== JSON.stringify(newProfile.equipment) ||
      JSON.stringify(oldProfile.injuryAreas) !== JSON.stringify(newProfile.injuryAreas) ||
      JSON.stringify(oldProfile.medicalConditions) !== JSON.stringify(newProfile.medicalConditions)
    ) {
      return true;
    }
    return false;
  }
}
