import { ValidationError, NotFoundError, ExternalServiceError } from '../../domain/errors/AppError.js';
import { DietPlanPromptBuilder } from './DietPlanPromptBuilder.js';
import { formatDietPlanForApi } from './formatDietPlanForApi.js';
import { GenerationRateLimitService } from '../rateLimit/GenerationRateLimitService.js';
import { validateDietPlanNumbers, validateDietPlanVariety } from './dietPlanValidator.js';
import { applyDietPlanScalingFallback } from './dietPlanNormalizer.js';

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
    let generated = await this.dietPlanGenerator.generate(prompt);

    let numberValidation = validateDietPlanNumbers({ plan: generated, profile });
    let varietyValidation = validateDietPlanVariety(generated);
    const initialIssues = [...numberValidation.issues, ...varietyValidation.issues];

    if (initialIssues.length > 0) {
      const retryUser = `${prompt.user}\n\nنکات اصلاحی برای رفع مشکلات تلاش قبلی:\n${initialIssues.map((i) => `- ${i}`).join('\n')}\nلطفاً تمام موارد فوق را دقیقاً اصلاح و برنامه کامل ۷ روزه را مجدداً با فرمت JSON تولید کنید.`;

      generated = await this.dietPlanGenerator.generate({
        system: prompt.system,
        user: retryUser,
      });

      // After retry: only HARD number checks can fail generation.
      numberValidation = validateDietPlanNumbers({ plan: generated, profile });
      if (!numberValidation.ok) {
        // Fall back to D2 proportional scaling
        generated = applyDietPlanScalingFallback({ plan: generated, profile });
        numberValidation = validateDietPlanNumbers({ plan: generated, profile });

        if (!numberValidation.ok) {
          throw new ExternalServiceError(
            `Generated diet plan failed validation: ${numberValidation.issues.join('; ')}`
          );
        }
      }

      // Soft variety checks after retry: log only, never throw 502
      varietyValidation = validateDietPlanVariety(generated);
      if (!varietyValidation.ok && typeof console.warn === 'function') {
        console.warn(
          `[GenerateWeeklyDietPlanUseCase] Soft variety/unit warnings after retry:\n${varietyValidation.issues.join('\n')}`
        );
      }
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
