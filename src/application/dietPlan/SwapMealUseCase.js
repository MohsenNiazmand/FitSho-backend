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

  async execute(userId, { calories, proteinG, carbsG, fatG, currentMealTitle, mealType }) {
    if (!calories || !proteinG || !carbsG || !fatG) {
      throw new ValidationError('calories, proteinG, carbsG, and fatG are required');
    }

    const profile = await this.dietProfileRepository.findByUserId(userId);
    if (!profile) {
      throw new ValidationError('Complete your diet profile before swapping meals');
    }

    const remainingAfter = await this.rateLimitService.checkAndTrackMealSwap(
      profile,
      this.dietProfileRepository
    );

    const prompt = this.promptBuilder.build({
      targetMacros: { calories, proteinG, carbsG, fatG },
      profile,
      currentMealTitle: currentMealTitle ?? null,
      mealType: mealType ?? null,
    });

    const meal = await this.mealGenerator.generate(prompt);

    return { meal, remaining_meal_swaps: remainingAfter };
  }
}
