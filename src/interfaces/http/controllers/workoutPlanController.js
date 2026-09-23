import { GenerateWeeklyWorkoutPlanUseCase } from '../../../application/workout/GenerateWeeklyWorkoutPlanUseCase.js';
import { WorkoutPlanRepository } from '../../../infrastructure/database/WorkoutPlanRepository.js';
import { WorkoutProfileRepository } from '../../../infrastructure/database/WorkoutProfileRepository.js';
import { DietProfileRepository } from '../../../infrastructure/database/DietProfileRepository.js';
import { createWorkoutPlanGenerator } from '../../../infrastructure/ai/workoutPlanGeneratorFactory.js';

const workoutPlanRepository = new WorkoutPlanRepository();
const workoutProfileRepository = new WorkoutProfileRepository();
const dietProfileRepository = new DietProfileRepository();
const workoutPlanAiClient = createWorkoutPlanGenerator();

const generateWeeklyWorkoutPlanUseCase = new GenerateWeeklyWorkoutPlanUseCase(
  workoutPlanRepository,
  workoutProfileRepository,
  dietProfileRepository,
  workoutPlanAiClient
);

export async function generateWeeklyWorkoutPlan(req, res, next) {
  try {
    const result = await generateWeeklyWorkoutPlanUseCase.execute(req.user.id);
    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
