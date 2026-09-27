import defaultPrisma from '../../infrastructure/database/prisma.js';

export class AdminDashboardService {
  constructor(prisma = defaultPrisma) {
    this.prisma = prisma;
  }

  async getStats() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      totalWorkoutPlans,
      totalDietPlans,
      totalExercises,
      activeUsersToday,
      newUsersToday,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.workoutPlan.count(),
      this.prisma.dietPlan.count(),
      this.prisma.exercise.count(),
      this.prisma.user.count({
        where: {
          updatedAt: { gte: startOfDay },
        },
      }),
      this.prisma.user.count({
        where: {
          createdAt: { gte: startOfDay },
        },
      }),
    ]);

    const stats = {
      totalUsers,
      totalWorkoutPlans,
      totalDietPlans,
      totalExercises,
      activeUsersToday,
      newUsersToday,
    };

    return {
      success: true,
      data: stats,
      ...stats,
    };
  }
}
