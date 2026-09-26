import { jest } from '@jest/globals';
import {
  GetActiveWorkoutPlanUseCase,
  ListWorkoutPlansUseCase,
  DeleteWorkoutPlanUseCase,
} from '../../../src/application/workout/WorkoutPlanUseCases.js';
import { NotFoundError } from '../../../src/domain/errors/AppError.js';

describe('Workout Plan Read & Delete UseCases Unit Tests', () => {
  let mockPlanRepo;
  let mockProfileRepo;
  let mockRateLimitService;

  const mockPlan = {
    id: 'plan_1',
    userId: 'user_1',
    status: 'active',
    summary: 'برنامه فعال',
    notes: { progression: 'پویا', safety: [] },
    sessions: [],
    createdAt: new Date(),
  };

  beforeEach(() => {
    mockPlanRepo = {
      findActiveByUserId: jest.fn(),
      listByUserId: jest.fn(),
      deleteById: jest.fn(),
    };

    mockProfileRepo = {
      findByUserId: jest.fn().mockResolvedValue({ id: 'prof_1' }),
    };

    mockRateLimitService = {
      calculateCurrentLimits: jest.fn().mockReturnValue({
        remaining_full_generations: 3,
        remaining_exercise_swaps: 5,
      }),
    };
  });

  describe('GetActiveWorkoutPlanUseCase', () => {
    test('should return formatted active plan with remaining limits', async () => {
      mockPlanRepo.findActiveByUserId.mockResolvedValue(mockPlan);
      const useCase = new GetActiveWorkoutPlanUseCase(
        mockPlanRepo,
        mockProfileRepo,
        mockRateLimitService
      );

      const result = await useCase.execute('user_1');

      expect(result.id).toBe('plan_1');
      expect(result.remaining_full_generations).toBe(3);
      expect(result.remaining_exercise_swaps).toBe(5);
    });

    test('should throw NotFoundError when active plan is missing', async () => {
      mockPlanRepo.findActiveByUserId.mockResolvedValue(null);
      const useCase = new GetActiveWorkoutPlanUseCase(
        mockPlanRepo,
        mockProfileRepo,
        mockRateLimitService
      );

      await expect(useCase.execute('user_1')).rejects.toThrow(NotFoundError);
    });
  });

  describe('ListWorkoutPlansUseCase', () => {
    test('should return paginated list of workout plans', async () => {
      mockPlanRepo.listByUserId.mockResolvedValue({
        items: [mockPlan],
        total: 1,
      });

      const useCase = new ListWorkoutPlansUseCase(mockPlanRepo);
      const result = await useCase.execute('user_1', { page: 1, limit: 10 });

      expect(result.items.length).toBe(1);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
    });
  });

  describe('DeleteWorkoutPlanUseCase', () => {
    test('should delete plan successfully when owned by user', async () => {
      mockPlanRepo.deleteById.mockResolvedValue(true);
      const useCase = new DeleteWorkoutPlanUseCase(mockPlanRepo);

      const result = await useCase.execute('plan_1', 'user_1');

      expect(result.message).toMatch(/deleted successfully/i);
    });

    test('should throw NotFoundError when plan is not found', async () => {
      mockPlanRepo.deleteById.mockResolvedValue(false);
      const useCase = new DeleteWorkoutPlanUseCase(mockPlanRepo);

      await expect(useCase.execute('plan_99', 'user_1')).rejects.toThrow(NotFoundError);
    });
  });
});
