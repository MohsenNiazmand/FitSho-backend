import { jest } from '@jest/globals';
import {
  AdminUserService,
  calculateDietQuotas,
  calculateWorkoutQuotas,
} from '../../../src/application/admin/AdminUserService.js';
import { NotFoundError } from '../../../src/domain/errors/AppError.js';

describe('AdminUserService', () => {
  let mockPrisma;
  let service;

  beforeEach(() => {
    mockPrisma = {
      user: {
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      dietProfile: {
        updateMany: jest.fn(),
      },
      workoutProfile: {
        updateMany: jest.fn(),
      },
      usageQuota: {
        updateMany: jest.fn(),
      },
    };
    service = new AdminUserService(mockPrisma);
  });

  describe('calculateDietQuotas', () => {
    it('returns default max quotas when profile is null or undefined', () => {
      const quota = calculateDietQuotas(null);
      expect(quota).toEqual({
        used: 0,
        max: 3,
        remaining: 3,
        swapsUsed: 0,
        swapsMax: 5,
        swapsRemaining: 5,
        lastGeneratedAt: null,
        lastSwappedAt: null,
      });
    });

    it('returns correct counts when within active window', () => {
      const now = new Date();
      const quota = calculateDietQuotas({
        fullDietGenerationsCount: 2,
        lastFullDietGenerationAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        dailyMealSwapsCount: 3,
        lastMealSwapAt: now.toISOString(),
      });

      expect(quota.used).toBe(2);
      expect(quota.remaining).toBe(1);
      expect(quota.swapsUsed).toBe(3);
      expect(quota.swapsRemaining).toBe(2);
    });

    it('resets counts if full generation is older than 7 days', () => {
      const now = new Date();
      const oldDate = new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000).toISOString();
      const quota = calculateDietQuotas({
        fullDietGenerationsCount: 3,
        lastFullDietGenerationAt: oldDate,
        dailyMealSwapsCount: 1,
        lastMealSwapAt: now.toISOString(),
      });

      expect(quota.used).toBe(0);
      expect(quota.remaining).toBe(3);
      expect(quota.swapsUsed).toBe(1);
    });
  });

  describe('calculateWorkoutQuotas', () => {
    it('returns default max quotas when profile is null', () => {
      const quota = calculateWorkoutQuotas(null);
      expect(quota).toEqual({
        used: 0,
        max: 3,
        remaining: 3,
        swapsUsed: 0,
        swapsMax: 5,
        swapsRemaining: 5,
        lastGeneratedAt: null,
        lastSwappedAt: null,
      });
    });

    it('returns correct workout counts when within active window', () => {
      const now = new Date();
      const quota = calculateWorkoutQuotas({
        fullWorkoutGenerationsCount: 1,
        lastFullWorkoutGenerationAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        dailyExerciseSwapsCount: 5,
        lastExerciseSwapAt: now.toISOString(),
      });

      expect(quota.used).toBe(1);
      expect(quota.remaining).toBe(2);
      expect(quota.swapsUsed).toBe(5);
      expect(quota.swapsRemaining).toBe(0);
    });
  });

  describe('listUsers', () => {
    it('returns paginated users list and metadata with quotas', async () => {
      mockPrisma.user.count.mockResolvedValue(25);
      mockPrisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          name: 'Ali',
          mobile: '09121111111',
          role: 'USER',
          dietProfile: {
            fullDietGenerationsCount: 1,
            lastFullDietGenerationAt: new Date().toISOString(),
            dailyMealSwapsCount: 0,
            lastMealSwapAt: null,
          },
          workoutProfile: null,
          _count: { workoutPlans: 2, dietPlans: 1 },
        },
      ]);

      const result = await service.listUsers({ page: 1, limit: 10, search: '0912' });

      expect(result.success).toBe(true);
      expect(result.users).toHaveLength(1);
      expect(result.users[0].quotas).toBeDefined();
      expect(result.users[0].quotas.diet.used).toBe(1);
      expect(result.users[0].quotas.workout.used).toBe(0);
      expect(result.pagination).toEqual({
        total: 25,
        page: 1,
        limit: 10,
        totalPages: 3,
      });
      expect(mockPrisma.user.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { mobile: { contains: '0912', mode: 'insensitive' } },
            { name: { contains: '0912', mode: 'insensitive' } },
          ],
        },
        skip: 0,
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: expect.any(Object),
      });
    });
  });

  describe('getUserById', () => {
    it('returns user details without password and with quotas', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        name: 'Ali',
        mobile: '09121111111',
        password: 'hashed-password',
        role: 'USER',
        dietProfile: { goal: 'weight_loss', fullDietGenerationsCount: 0 },
        workoutProfile: { daysPerWeek: 3, fullWorkoutGenerationsCount: 2, lastFullWorkoutGenerationAt: new Date().toISOString() },
        dietPlans: [],
        workoutPlans: [],
        supplements: [],
      });

      const result = await service.getUserById('u1');

      expect(result.success).toBe(true);
      expect(result.user.password).toBeUndefined();
      expect(result.user.name).toBe('Ali');
      expect(result.user.quotas).toBeDefined();
      expect(result.user.quotas.workout.used).toBe(2);
      expect(result.user.quotas.workout.remaining).toBe(1);
    });

    it('throws NotFoundError when user is not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getUserById('non-existent')).rejects.toThrow(NotFoundError);
    });
  });

  describe('resetUserQuotas', () => {
    it('throws NotFoundError when user is not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.resetUserQuotas('non-existent')).rejects.toThrow(NotFoundError);
    });

    it('resets all quotas (diet, workout, and usageQuota) by default', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', mobile: '09121111111' })
        .mockResolvedValueOnce({
          id: 'u1',
          name: 'Ali',
          mobile: '09121111111',
          dietProfile: { fullDietGenerationsCount: 0, dailyMealSwapsCount: 0 },
          workoutProfile: { fullWorkoutGenerationsCount: 0, dailyExerciseSwapsCount: 0 },
          dietPlans: [],
          workoutPlans: [],
          supplements: [],
        });
      mockPrisma.dietProfile.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.workoutProfile.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.usageQuota.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.resetUserQuotas('u1');

      expect(mockPrisma.dietProfile.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        data: {
          fullDietGenerationsCount: 0,
          dailyMealSwapsCount: 0,
          lastFullDietGenerationAt: null,
          lastMealSwapAt: null,
        },
      });
      expect(mockPrisma.workoutProfile.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        data: {
          fullWorkoutGenerationsCount: 0,
          dailyExerciseSwapsCount: 0,
          lastFullWorkoutGenerationAt: null,
          lastExerciseSwapAt: null,
        },
      });
      expect(mockPrisma.usageQuota.updateMany).toHaveBeenCalledTimes(2);
      expect(result.success).toBe(true);
      expect(result.user.quotas.diet.remaining).toBe(3);
      expect(result.user.quotas.workout.remaining).toBe(3);
    });

    it('resets only diet quotas when target is diet', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', mobile: '09121111111' })
        .mockResolvedValueOnce({
          id: 'u1',
          name: 'Ali',
          mobile: '09121111111',
          dietProfile: null,
          workoutProfile: null,
          dietPlans: [],
          workoutPlans: [],
          supplements: [],
        });
      mockPrisma.dietProfile.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.usageQuota.updateMany.mockResolvedValue({ count: 1 });

      await service.resetUserQuotas('u1', { target: 'diet' });

      expect(mockPrisma.dietProfile.updateMany).toHaveBeenCalled();
      expect(mockPrisma.workoutProfile.updateMany).not.toHaveBeenCalled();
    });

    it('resets only workout quotas when target is workout', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', mobile: '09121111111' })
        .mockResolvedValueOnce({
          id: 'u1',
          name: 'Ali',
          mobile: '09121111111',
          dietProfile: null,
          workoutProfile: null,
          dietPlans: [],
          workoutPlans: [],
          supplements: [],
        });
      mockPrisma.workoutProfile.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.usageQuota.updateMany.mockResolvedValue({ count: 1 });

      await service.resetUserQuotas('u1', { target: 'workout' });

      expect(mockPrisma.workoutProfile.updateMany).toHaveBeenCalled();
      expect(mockPrisma.dietProfile.updateMany).not.toHaveBeenCalled();
    });
  });
});

