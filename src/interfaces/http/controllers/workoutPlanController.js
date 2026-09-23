import { GenerateWeeklyWorkoutPlanUseCase } from '../../../application/workout/GenerateWeeklyWorkoutPlanUseCase.js';
import {
  GetActiveWorkoutPlanUseCase,
  ListWorkoutPlansUseCase,
  DeleteWorkoutPlanUseCase,
} from '../../../application/workout/WorkoutPlanUseCases.js';
import { SwapExerciseUseCase } from '../../../application/workout/SwapExerciseUseCase.js';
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

const getActiveWorkoutPlanUseCase = new GetActiveWorkoutPlanUseCase(
  workoutPlanRepository,
  workoutProfileRepository
);

const listWorkoutPlansUseCase = new ListWorkoutPlansUseCase(workoutPlanRepository);
const deleteWorkoutPlanUseCase = new DeleteWorkoutPlanUseCase(workoutPlanRepository);
const swapExerciseUseCase = new SwapExerciseUseCase(
  workoutPlanRepository,
  workoutProfileRepository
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

export async function getActiveWorkoutPlan(req, res, next) {
  try {
    const result = await getActiveWorkoutPlanUseCase.execute(req.user.id);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listWorkoutPlansHistory(req, res, next) {
  try {
    const { page, limit } = req.query;
    const result = await listWorkoutPlansUseCase.execute(req.user.id, { page, limit });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteWorkoutPlan(req, res, next) {
  try {
    const result = await deleteWorkoutPlanUseCase.execute(req.params.id, req.user.id);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function swapExercise(req, res, next) {
  try {
    const { day, itemId } = req.body;
    const result = await swapExerciseUseCase.execute(req.user.id, req.params.id, { day, itemId });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
