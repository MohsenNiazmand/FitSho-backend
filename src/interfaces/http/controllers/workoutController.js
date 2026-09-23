import { WorkoutOptionsService } from '../../../application/workout/WorkoutOptionsService.js';
import {
  GetWorkoutProfileUseCase,
  UpdateWorkoutProfileUseCase,
} from '../../../application/workout/WorkoutProfileUseCases.js';
import { WorkoutProfileRepository } from '../../../infrastructure/database/WorkoutProfileRepository.js';
import { DietProfileRepository } from '../../../infrastructure/database/DietProfileRepository.js';
import { UserRepository } from '../../../infrastructure/database/UserRepository.js';
import { UsageQuotaRepository } from '../../../infrastructure/database/UsageQuotaRepository.js';

const workoutOptionsService = new WorkoutOptionsService();
const workoutProfileRepository = new WorkoutProfileRepository();
const dietProfileRepository = new DietProfileRepository();
const userRepository = new UserRepository();
const usageQuotaRepository = new UsageQuotaRepository();

const getWorkoutProfileUseCase = new GetWorkoutProfileUseCase(workoutProfileRepository);
const updateWorkoutProfileUseCase = new UpdateWorkoutProfileUseCase(
  workoutProfileRepository,
  dietProfileRepository,
  workoutOptionsService,
  undefined,
  undefined,
  userRepository,
  usageQuotaRepository
);

export async function getWorkoutProfileOptions(req, res, next) {
  try {
    const options = workoutOptionsService.getOptions();
    return res.status(200).json({
      success: true,
      data: options,
    });
  } catch (error) {
    next(error);
  }
}

export async function getWorkoutProfile(req, res, next) {
  try {
    const profile = await getWorkoutProfileUseCase.execute(req.user.id);
    return res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateWorkoutProfile(req, res, next) {
  try {
    const result = await updateWorkoutProfileUseCase.execute(req.user.id, req.body, {
      user: req.user,
    });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
