import { MealLogRepository } from '../../../infrastructure/database/MealLogRepository.js';
import { DietPlanRepository } from '../../../infrastructure/database/DietPlanRepository.js';
import {
  GetLastMealUseCase,
  GetMealLogStatsUseCase,
  GetTodayMealLogsUseCase,
  LogMealConsumedUseCase,
} from '../../../application/mealLog/LogMealConsumedUseCase.js';

const mealLogRepository = new MealLogRepository();
const dietPlanRepository = new DietPlanRepository();

const logMealConsumedUseCase = new LogMealConsumedUseCase(mealLogRepository, dietPlanRepository);
const getLastMealUseCase = new GetLastMealUseCase(mealLogRepository);
const getMealLogStatsUseCase = new GetMealLogStatsUseCase(mealLogRepository, dietPlanRepository);
const getTodayMealLogsUseCase = new GetTodayMealLogsUseCase(mealLogRepository);

export async function logMealConsumed(req, res, next) {
  try {
    const result = await logMealConsumedUseCase.execute(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getLastMeal(req, res, next) {
  try {
    const result = await getLastMealUseCase.execute(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getMealLogStats(req, res, next) {
  try {
    const result = await getMealLogStatsUseCase.execute(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getTodayMealLogs(req, res, next) {
  try {
    const result = await getTodayMealLogsUseCase.execute(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
