import { jest } from '@jest/globals';
import { AdminUserService } from '../../../src/application/admin/AdminUserService.js';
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
    };
    service = new AdminUserService(mockPrisma);
  });

  describe('listUsers', () => {
    it('returns paginated users list and metadata', async () => {
      mockPrisma.user.count.mockResolvedValue(25);
      mockPrisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          name: 'Ali',
          mobile: '09121111111',
          role: 'USER',
          _count: { workoutPlans: 2, dietPlans: 1 },
        },
      ]);

      const result = await service.listUsers({ page: 1, limit: 10, search: '0912' });

      expect(result.success).toBe(true);
      expect(result.users).toHaveLength(1);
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
    it('returns user details without password', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        name: 'Ali',
        mobile: '09121111111',
        password: 'hashed-password',
        role: 'USER',
        dietProfile: { goal: 'weight_loss' },
        workoutProfile: { daysPerWeek: 3 },
        dietPlans: [],
        workoutPlans: [],
        supplements: [],
      });

      const result = await service.getUserById('u1');

      expect(result.success).toBe(true);
      expect(result.user.password).toBeUndefined();
      expect(result.user.name).toBe('Ali');
      expect(result.user.dietProfile.goal).toBe('weight_loss');
    });

    it('throws NotFoundError when user is not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getUserById('non-existent')).rejects.toThrow(NotFoundError);
    });
  });
});
