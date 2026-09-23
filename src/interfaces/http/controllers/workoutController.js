import { WorkoutOptionsService } from '../../../application/workout/WorkoutOptionsService.js';

const workoutOptionsService = new WorkoutOptionsService();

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
