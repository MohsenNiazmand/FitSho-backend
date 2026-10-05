import { ExternalServiceError, ValidationError } from '../../domain/errors/AppError.js';
import { MealSwapPromptBuilder } from './MealSwapPromptBuilder.js';
import { GenerationRateLimitService } from '../rateLimit/GenerationRateLimitService.js';
import { recomputeMealCalories } from './dietPlanNormalizer.js';

const MEAL_CALORIE_TOLERANCE_FRACTION = 0.10; // ±10%

function isMealCaloriesWithinTolerance(mealCalories, targetCalories) {
  const minAllowed = Math.round(targetCalories * (1 - MEAL_CALORIE_TOLERANCE_FRACTION));
  const maxAllowed = Math.round(targetCalories * (1 + MEAL_CALORIE_TOLERANCE_FRACTION));
  return mealCalories >= minAllowed && mealCalories <= maxAllowed;
}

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

    const targetCalories = Number(calories);
    const targetMacros = {
      calories: targetCalories,
      proteinG: Number(proteinG),
      carbsG: Number(carbsG),
      fatG: Number(fatG),
    };

    const prompt = this.promptBuilder.build({
      targetMacros,
      profile,
      currentMealTitle: currentMealTitle ?? null,
      mealType: mealType ?? null,
      otherMealsOfDay: otherMealsOfDay ?? [],
    });

    let rawMeal = await this.mealGenerator.generate(prompt);
    let meal = recomputeMealCalories(rawMeal);

    if (!isMealCaloriesWithinTolerance(meal.calories, targetCalories)) {
      const minAllowed = Math.round(targetCalories * (1 - MEAL_CALORIE_TOLERANCE_FRACTION));
      const maxAllowed = Math.round(targetCalories * (1 + MEAL_CALORIE_TOLERANCE_FRACTION));
      const retryPrompt = this.promptBuilder.build({
        targetMacros,
        profile,
        currentMealTitle: currentMealTitle ?? null,
        mealType: mealType ?? null,
        otherMealsOfDay: otherMealsOfDay ?? [],
        retryIssue: `کالری محاسبه‌شده برای وعده قبلی (${meal.calories}) بیش از ۱۰٪ با کالری هدف (${targetCalories}) فاصله داشت. کالری باید بین ${minAllowed} تا ${maxAllowed} کیلوکالری باشد.`,
      });

      const retryRawMeal = await this.mealGenerator.generate(retryPrompt);
      meal = recomputeMealCalories(retryRawMeal);

      if (!isMealCaloriesWithinTolerance(meal.calories, targetCalories)) {
        throw new ExternalServiceError(
          `Swapped meal calories (${meal.calories}) differ by more than 10% from target (${targetCalories}) after retry`
        );
      }
    }

    const remainingAfter = await this.rateLimitService.checkAndTrackMealSwap(
      profile,
      this.dietProfileRepository
    );

    return { meal, remaining_meal_swaps: remainingAfter };
  }
}
