import { NotFoundError } from '../../domain/errors/AppError.js';
import { WorkoutRateLimitService } from '../rateLimit/WorkoutRateLimitService.js';
import { formatWorkoutPlanForApi } from './formatWorkoutPlanForApi.js';

export class GetActiveWorkoutPlanUseCase {
  constructor(
    workoutPlanRepository,
    workoutProfileRepository,
    workoutRateLimitService = new WorkoutRateLimitService()
  ) {
    this.workoutPlanRepository = workoutPlanRepository;
    this.workoutProfileRepository = workoutProfileRepository;
    this.workoutRateLimitService = workoutRateLimitService;
  }

  async execute(userId) {
    const workoutProfile = await this.workoutProfileRepository.findByUserId(userId);
    const activePlan = await this.workoutPlanRepository.findActiveByUserId(userId);

    if (!activePlan) {
      throw new NotFoundError('Active workout plan not found');
    }

    const limits = this.workoutRateLimitService.calculateCurrentLimits(workoutProfile);

    return {
      ...formatWorkoutPlanForApi(activePlan),
      remaining_full_generations: limits.remaining_full_generations,
      remaining_exercise_swaps: limits.remaining_exercise_swaps,
    };
  }
}

export class ListWorkoutPlansUseCase {
  constructor(workoutPlanRepository) {
    this.workoutPlanRepository = workoutPlanRepository;
  }

  async execute(userId, { page = 1, limit = 10 } = {}) {
    const parsedPage = Math.max(1, Number(page) || 1);
    const parsedLimit = Math.min(50, Math.max(1, Number(limit) || 10));

    const { items, total } = await this.workoutPlanRepository.listByUserId(userId, {
      page: parsedPage,
      limit: parsedLimit,
    });

    const formattedItems = items.map(formatWorkoutPlanForApi);

    return {
      items: formattedItems,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total,
        totalPages: Math.ceil(total / parsedLimit),
      },
    };
  }
}

export class DeleteWorkoutPlanUseCase {
  constructor(workoutPlanRepository) {
    this.workoutPlanRepository = workoutPlanRepository;
  }

  async execute(id, userId) {
    const deleted = await this.workoutPlanRepository.deleteById(id, userId);

    if (!deleted) {
      throw new NotFoundError('Workout plan not found');
    }

    return {
      message: 'Workout plan deleted successfully',
    };
  }
}
