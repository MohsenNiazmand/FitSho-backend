import { DietProfileRepository } from '../../../infrastructure/database/DietProfileRepository.js';
import { DietPlanRepository } from '../../../infrastructure/database/DietPlanRepository.js';
import {
  GenerateWeeklyDietPlanUseCase,
  GetActiveDietPlanUseCase,
  ListDietPlansUseCase,
  DeleteDietPlanUseCase,
} from '../../../application/dietPlan/GenerateWeeklyDietPlanUseCase.js';
import { DietPlanPromptBuilder } from '../../../application/dietPlan/DietPlanPromptBuilder.js';
import { createDietPlanGenerator } from '../../../infrastructure/ai/dietPlanGeneratorFactory.js';
import { GenerationRateLimitService } from '../../../application/rateLimit/GenerationRateLimitService.js';

const dietProfileRepository = new DietProfileRepository();
const dietPlanRepository = new DietPlanRepository();

const generateWeeklyDietPlanUseCase = new GenerateWeeklyDietPlanUseCase(
  dietProfileRepository,
  dietPlanRepository,
  createDietPlanGenerator(),
  new DietPlanPromptBuilder()
);
const getActiveDietPlanUseCase = new GetActiveDietPlanUseCase(
  dietPlanRepository,
  dietProfileRepository,
  new GenerationRateLimitService()
);
const listDietPlansUseCase = new ListDietPlansUseCase(dietPlanRepository);
const deleteDietPlanUseCase = new DeleteDietPlanUseCase(dietPlanRepository);

export async function generateDietPlan(req, res, next) {
  try {
    const result = await generateWeeklyDietPlanUseCase.execute(req.user.id);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function deleteDietPlan(req, res, next) {
  try {
    await deleteDietPlanUseCase.execute(req.params.id, req.user.id);
    res.status(200).json({ success: true, message: 'Diet plan deleted successfully' });
  } catch (error) {
    next(error);
  }
}

export async function getActiveDietPlan(req, res, next) {
  try {
    const result = await getActiveDietPlanUseCase.execute(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function listDietPlanHistory(req, res, next) {
  try {
    const result = await listDietPlansUseCase.execute(req.user.id, {
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
