import { ValidationError } from '../../domain/errors/AppError.js';
import { MealSwapPromptBuilder } from './MealSwapPromptBuilder.js';
import { GenerationRateLimitService } from '../rateLimit/GenerationRateLimitService.js';

export class SwapMealUseCase {
  constructor(dietProfileRepository, mealGenerator, promptBuilder, rateLimitService) {
    this.dietProfileRepository = dietProfileRepository;
    this.mealGenerator = mealGenerator;
    this.promptBuilder = promptBuilder ?? new MealSwapPromptBuilder();
    this.rateLimitService = rateLimitService ?? new GenerationRateLimitService();
  }

  async execute(
    userId,
    { calories, proteinG, carbsG, fatG, currentMealTitle, mealType, otherMealsOfDay }
  ) {
    if (!calories || !proteinG || !carbsG || !fatG) {
      throw new ValidationError('calories, proteinG, carbsG, and fatG are required');
    }

    if (
      otherMealsOfDay !== undefined &&
      (!Array.isArray(otherMealsOfDay) || !otherMealsOfDay.every((item) => typeof item === 'string'))
    ) {
      throw new ValidationError('otherMealsOfDay must be an array of strings');
    }

    const profile = await this.dietProfileRepository.findByUserId(userId);
    if (!profile) {
      throw new ValidationError('Complete your diet profile before swapping meals');
    }

    this.rateLimitService.assertMealSwapAllowed(profile);

    const prompt = this.promptBuilder.build({
      targetMacros: { calories, proteinG, carbsG, fatG },
      profile,
      currentMealTitle: currentMealTitle ?? null,
      mealType: mealType ?? null,
      otherMealsOfDay: otherMealsOfDay ?? [],
    });

    const meal = await this.mealGenerator.generate(prompt);

    const remainingAfter = await this.rateLimitService.checkAndTrackMealSwap(
      profile,
      this.dietProfileRepository
    );

    return { meal, remaining_meal_swaps: remainingAfter };
  }
}
