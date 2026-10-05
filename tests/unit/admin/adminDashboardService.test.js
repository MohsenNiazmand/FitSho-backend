import { jest } from '@jest/globals';
import { AdminDashboardService } from '../../../src/application/admin/AdminDashboardService.js';

describe('AdminDashboardService', () => {
  let mockPrisma;
  let service;

  beforeEach(() => {
    mockPrisma = {
      user: {
        count: jest.fn(),
      },
      workoutPlan: {
        count: jest.fn(),
      },
      dietPlan: {
        count: jest.fn(),
      },
      exercise: {
        count: jest.fn(),
      },
    };
    service = new AdminDashboardService(mockPrisma);
  });

  it('calculates and returns dashboard statistics correctly', async () => {
    mockPrisma.user.count
      .mockResolvedValueOnce(50) // totalUsers
      .mockResolvedValueOnce(12) // activeUsersToday
      .mockResolvedValueOnce(3); // newUsersToday

    mockPrisma.workoutPlan.count.mockResolvedValueOnce(30);
    mockPrisma.dietPlan.count.mockResolvedValueOnce(25);
    mockPrisma.exercise.count.mockResolvedValueOnce(120);

    const result = await service.getStats();

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      totalUsers: 50,
      totalWorkoutPlans: 30,
      totalDietPlans: 25,
      totalExercises: 120,
      activeUsersToday: 12,
      newUsersToday: 3,
    });
    expect(result.totalUsers).toBe(50);
    expect(result.totalWorkoutPlans).toBe(30);
  });
});
