import { ValidationError, NotFoundError, ExternalServiceError } from '../../domain/errors/AppError.js';
import { DietPlanPromptBuilder } from './DietPlanPromptBuilder.js';
import { formatDietPlanForApi } from './formatDietPlanForApi.js';
import { GenerationRateLimitService } from '../rateLimit/GenerationRateLimitService.js';
import { validateDietPlanNumbers, validateDietPlanVariety } from './dietPlanValidator.js';
import { validateDietPlanRestrictions } from './dietRestrictions.js';
import { applyDietPlanScalingFallback, recomputePlanCalories } from './dietPlanNormalizer.js';

export class GenerateWeeklyDietPlanUseCase {
  constructor(dietProfileRepository, dietPlanRepository, dietPlanGenerator, promptBuilder, rateLimitService) {
    this.dietProfileRepository = dietProfileRepository;
    this.dietPlanRepository = dietPlanRepository;
    this.dietPlanGenerator = dietPlanGenerator;
    this.promptBuilder = promptBuilder ?? new DietPlanPromptBuilder();
    this.rateLimitService = rateLimitService ?? new GenerationRateLimitService();
  }

  async execute(userId) {
    const profile = await this.dietProfileRepository.findByUserId(userId);

    if (!profile) {
      throw new ValidationError('Complete your diet profile before generating a weekly plan');
    }

    this.rateLimitService.assertFullGenerationAllowed(profile);

    const prompt = this.promptBuilder.build(profile);
    const firstAttempt = this._prepareAttempt(await this.dietPlanGenerator.generate(prompt), profile);

    let generated = firstAttempt.plan;
    if (firstAttempt.shouldRetry) {
      generated = await this._retryOnce({ prompt, profile, firstAttempt });
    } else if (firstAttempt.issues.length > 0) {
      console.warn(
        `[GenerateWeeklyDietPlanUseCase] Soft warnings (no retry):\n${firstAttempt.issues.join('\n')}`
      );
    }

    // Only touch the existing active plan once generation has succeeded, so a
    // failed AI call or invalid response never leaves the user without an
    // active plan.
    await this.dietPlanRepository.archiveActiveByUserId(userId);

    const saved = await this.dietPlanRepository.create({
      userId,
      status: 'active',
      dailyCalorieTarget: generated.dailyCalorieTarget,
      days: generated.days,
    });

    const remainingAfter = await this.rateLimitService.checkAndTrackFullGeneration(
      profile,
      this.dietProfileRepository
    );

    return {
      ...formatDietPlanForApi(saved),
      remaining_full_generations: remainingAfter,
    };
  }

  /**
   * Normalizes a generated plan (calories derived from macros) and validates it.
   * Hard issues are calorie/safety problems; soft issues are variety and protein hints.
   */
  _prepareAttempt(rawPlan, profile) {
    // Work on a copy: normalization and scaling mutate meals in place.
    const plan = rawPlan && typeof rawPlan === 'object' ? structuredClone(rawPlan) : rawPlan;
    recomputePlanCalories(plan);
    const numbers = validateDietPlanNumbers({ plan, profile });
    const variety = validateDietPlanVariety(plan);
    // Allergies/dietary restrictions are a safety rule: a violation is always a hard issue.
    const restrictions = validateDietPlanRestrictions({ plan, profile });
    const hardOk = numbers.ok && restrictions.ok;
    return {
      plan,
      hardOk,
      hardIssues: [...restrictions.issues, ...numbers.hardIssues],
      issues: [...restrictions.issues, ...numbers.issues, ...variety.issues],
      // Hard problems and duplicate dish names justify a second (costly) AI call.
      shouldRetry: !hardOk || variety.titleIssues.length > 0,
    };
  }

  /**
   * Single retry with the issue list. The first attempt is kept whenever it is
   * hard-valid and the retry fails or is worse, so a retry can never turn an
   * acceptable plan into an error.
   */
  async _retryOnce({ prompt, profile, firstAttempt }) {
    const retryUser = `${prompt.user}\n\nنکات اصلاحی برای رفع مشکلات تلاش قبلی:\n${firstAttempt.issues
      .map((i) => `- ${i}`)
      .join('\n')}\nلطفاً تمام موارد فوق را دقیقاً اصلاح و برنامه کامل ۷ روزه را مجدداً با فرمت JSON تولید کنید.`;

    console.warn(
      `[GenerateWeeklyDietPlanUseCase] Retrying once (hardOk=${firstAttempt.hardOk}). Issues:\n${firstAttempt.issues.slice(0, 15).join('\n')}`
    );

    let retryAttempt = null;
    let retryError = null;
    try {
      const retryPlan = await this.dietPlanGenerator.generate({ system: prompt.system, user: retryUser });
      retryAttempt = this._prepareAttempt(retryPlan, profile);
      if (!retryAttempt.hardOk) {
        applyDietPlanScalingFallback({ plan: retryAttempt.plan, profile });
        retryAttempt = this._prepareAttempt(retryAttempt.plan, profile);
      }
    } catch (error) {
      retryError = error;
    }

    if (retryAttempt?.hardOk) {
      if (retryAttempt.issues.length > 0) {
        console.warn(
          `[GenerateWeeklyDietPlanUseCase] Soft warnings after retry:\n${retryAttempt.issues.join('\n')}`
        );
      }
      return retryAttempt.plan;
    }

    // Retry failed or is still hard-invalid: prefer the first attempt if it was acceptable.
    if (firstAttempt.hardOk) {
      console.warn(
        `[GenerateWeeklyDietPlanUseCase] Retry ${
          retryError ? `failed (${retryError.message})` : 'did not fix hard issues'
        }; keeping the first plan.`
      );
      return firstAttempt.plan;
    }

    // Neither attempt is hard-valid: try scaling the first plan before giving up.
    applyDietPlanScalingFallback({ plan: firstAttempt.plan, profile });
    const scaledFirst = this._prepareAttempt(firstAttempt.plan, profile);
    if (scaledFirst.hardOk) return scaledFirst.plan;

    if (retryError) throw retryError;
    throw new ExternalServiceError(
      `Generated diet plan failed validation: ${(retryAttempt?.hardIssues ?? firstAttempt.hardIssues).join('; ')}`
    );
  }
}

export class GetActiveDietPlanUseCase {
  constructor(dietPlanRepository, dietProfileRepository, rateLimitService) {
    this.dietPlanRepository = dietPlanRepository;
    this.dietProfileRepository = dietProfileRepository;
    this.rateLimitService = rateLimitService;
  }

  async execute(userId) {
    const [plan, profile] = await Promise.all([
      this.dietPlanRepository.findActiveByUserId(userId),
      this.dietProfileRepository ? this.dietProfileRepository.findByUserId(userId) : Promise.resolve(null),
    ]);

    if (!plan) {
      throw new NotFoundError('Active diet plan not found');
    }

    const limits = this.rateLimitService
      ? this.rateLimitService.calculateCurrentLimits(profile)
      : {};

    return { ...formatDietPlanForApi(plan), ...limits };
  }
}

export class ListDietPlansUseCase {
  constructor(dietPlanRepository) {
    this.dietPlanRepository = dietPlanRepository;
  }

  async execute(userId, input = {}) {
    const { page, limit } = this._validate(input);
    const { items, total } = await this.dietPlanRepository.listByUserId(userId, { page, limit });

    return {
      items: items.map((plan) => formatDietPlanForApi(plan)),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  _validate(input) {
    const page = input.page === undefined ? 1 : input.page;
    if (!Number.isInteger(page) || page <= 0) {
      throw new ValidationError('page must be a positive integer');
    }

    const limit = input.limit === undefined ? 10 : input.limit;
    if (!Number.isInteger(limit) || limit <= 0 || limit > 50) {
      throw new ValidationError('limit must be a positive integer up to 50');
    }

    return { page, limit };
  }
}

export class DeleteDietPlanUseCase {
  constructor(dietPlanRepository) {
    this.dietPlanRepository = dietPlanRepository;
  }

  async execute(id, userId) {
    const deleted = await this.dietPlanRepository.deleteById(id, userId);
    if (!deleted) {
      throw new NotFoundError('Diet plan not found');
    }
    return true;
  }
}
