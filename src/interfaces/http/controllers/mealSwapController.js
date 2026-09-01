import { DietProfileRepository } from '../../../infrastructure/database/DietProfileRepository.js';
import { MealSwapAiClient } from '../../../infrastructure/ai/MealSwapAiClient.js';
import { SwapMealUseCase } from '../../../application/dietPlan/SwapMealUseCase.js';

const swapMealUseCase = new SwapMealUseCase(
  new DietProfileRepository(),
  new MealSwapAiClient()
);

export async function swapMeal(req, res, next) {
  try {
    const { calories, proteinG, carbsG, fatG, currentMealTitle, mealType } = req.body;
    const result = await swapMealUseCase.execute(req.user.id, {
      calories: Number(calories),
      proteinG: Number(proteinG),
      carbsG: Number(carbsG),
      fatG: Number(fatG),
      currentMealTitle: typeof currentMealTitle === 'string' ? currentMealTitle.trim() : null,
      mealType: typeof mealType === 'string' ? mealType.trim() : null,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
