import defaultPrisma from '../../infrastructure/database/prisma.js';
import { NotFoundError } from '../../domain/errors/AppError.js';
import { getTehranDateParts } from '../shared/tehranTime.js';

const MAX_FULL_GENERATIONS = 3;
const FULL_GENERATION_WINDOW_DAYS = 7;
const MAX_SWAPS = 5;

export function calculateDietQuotas(dietProfile) {
  if (!dietProfile) {
    return {
      used: 0,
      max: MAX_FULL_GENERATIONS,
      remaining: MAX_FULL_GENERATIONS,
      swapsUsed: 0,
      swapsMax: MAX_SWAPS,
      swapsRemaining: MAX_SWAPS,
      lastGeneratedAt: null,
      lastSwappedAt: null,
    };
  }

  const now = new Date();
  const lastGen = dietProfile.lastFullDietGenerationAt ? new Date(dietProfile.lastFullDietGenerationAt) : null;
  const isGenExpired = !lastGen || (now - lastGen) >= FULL_GENERATION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const genCount = isGenExpired ? 0 : (dietProfile.fullDietGenerationsCount || 0);

  const lastSwap = dietProfile.lastMealSwapAt ? new Date(dietProfile.lastMealSwapAt) : null;
  const isSwapExpired = !lastSwap || getTehranDateParts(now).dateKey !== getTehranDateParts(lastSwap).dateKey;
  const swapCount = isSwapExpired ? 0 : (dietProfile.dailyMealSwapsCount || 0);

  return {
    used: genCount,
    max: MAX_FULL_GENERATIONS,
    remaining: Math.max(0, MAX_FULL_GENERATIONS - genCount),
    swapsUsed: swapCount,
    swapsMax: MAX_SWAPS,
    swapsRemaining: Math.max(0, MAX_SWAPS - swapCount),
    lastGeneratedAt: dietProfile.lastFullDietGenerationAt,
    lastSwappedAt: dietProfile.lastMealSwapAt,
  };
}

export function calculateWorkoutQuotas(workoutProfile) {
  if (!workoutProfile) {
    return {
      used: 0,
      max: MAX_FULL_GENERATIONS,
      remaining: MAX_FULL_GENERATIONS,
      swapsUsed: 0,
      swapsMax: MAX_SWAPS,
      swapsRemaining: MAX_SWAPS,
      lastGeneratedAt: null,
      lastSwappedAt: null,
    };
  }

  const now = new Date();
  const lastGen = workoutProfile.lastFullWorkoutGenerationAt ? new Date(workoutProfile.lastFullWorkoutGenerationAt) : null;
  const isGenExpired = !lastGen || (now - lastGen) >= FULL_GENERATION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const genCount = isGenExpired ? 0 : (workoutProfile.fullWorkoutGenerationsCount || 0);

  const lastSwap = workoutProfile.lastExerciseSwapAt ? new Date(workoutProfile.lastExerciseSwapAt) : null;
  const isSwapExpired = !lastSwap || getTehranDateParts(now).dateKey !== getTehranDateParts(lastSwap).dateKey;
  const swapCount = isSwapExpired ? 0 : (workoutProfile.dailyExerciseSwapsCount || 0);

  return {
    used: genCount,
    max: MAX_FULL_GENERATIONS,
    remaining: Math.max(0, MAX_FULL_GENERATIONS - genCount),
    swapsUsed: swapCount,
    swapsMax: MAX_SWAPS,
    swapsRemaining: Math.max(0, MAX_SWAPS - swapCount),
    lastGeneratedAt: workoutProfile.lastFullWorkoutGenerationAt,
    lastSwappedAt: workoutProfile.lastExerciseSwapAt,
  };
}

export class AdminUserService {
  constructor(prisma = defaultPrisma) {
    this.prisma = prisma;
  }

  async listUsers({ page = 1, limit = 10, search = '' } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const where = {};
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { mobile: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, rawUsers] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limitNum,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          mobile: true,
          name: true,
          role: true,
          createdAt: true,
          updatedAt: true,
          dietProfile: {
            select: {
              fullDietGenerationsCount: true,
              lastFullDietGenerationAt: true,
              dailyMealSwapsCount: true,
              lastMealSwapAt: true,
            },
          },
          workoutProfile: {
            select: {
              fullWorkoutGenerationsCount: true,
              lastFullWorkoutGenerationAt: true,
              dailyExerciseSwapsCount: true,
              lastExerciseSwapAt: true,
            },
          },
          _count: {
            select: {
              workoutPlans: true,
              dietPlans: true,
            },
          },
        },
      }),
    ]);

    const users = rawUsers.map((u) => {
      const { dietProfile, workoutProfile, ...rest } = u;
      return {
        ...rest,
        quotas: {
          diet: calculateDietQuotas(dietProfile),
          workout: calculateWorkoutQuotas(workoutProfile),
        },
      };
    });

    const totalPages = Math.ceil(total / limitNum) || 1;

    const pagination = {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
    };

    return {
      success: true,
      users,
      pagination,
      data: {
        users,
        pagination,
      },
    };
  }

  async getUserById(id) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        dietProfile: true,
        workoutProfile: true,
        dietPlans: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        workoutPlans: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        supplements: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    const { password, ...safeUser } = user;
    safeUser.quotas = {
      diet: calculateDietQuotas(safeUser.dietProfile),
      workout: calculateWorkoutQuotas(safeUser.workoutProfile),
    };

    return {
      success: true,
      user: safeUser,
      data: safeUser,
    };
  }

  async resetUserQuotas(userId, { target = 'all' } = {}) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, mobile: true },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    const resetDiet = target === 'all' || target === 'diet';
    const resetWorkout = target === 'all' || target === 'workout';

    const updates = [];

    if (resetDiet) {
      updates.push(
        this.prisma.dietProfile.updateMany({
          where: { userId },
          data: {
            fullDietGenerationsCount: 0,
            dailyMealSwapsCount: 0,
            lastFullDietGenerationAt: null,
            lastMealSwapAt: null,
          },
        })
      );
      if (user.mobile) {
        updates.push(
          this.prisma.usageQuota.updateMany({
            where: { mobile: user.mobile },
            data: {
              fullDietGenerationsCount: 0,
              dailyMealSwapsCount: 0,
              lastFullDietGenerationAt: null,
              lastMealSwapAt: null,
            },
          })
        );
      }
    }

    if (resetWorkout) {
      updates.push(
        this.prisma.workoutProfile.updateMany({
          where: { userId },
          data: {
            fullWorkoutGenerationsCount: 0,
            dailyExerciseSwapsCount: 0,
            lastFullWorkoutGenerationAt: null,
            lastExerciseSwapAt: null,
          },
        })
      );
      if (user.mobile) {
        updates.push(
          this.prisma.usageQuota.updateMany({
            where: { mobile: user.mobile },
            data: {
              fullWorkoutGenerationsCount: 0,
              dailyExerciseSwapsCount: 0,
              lastFullWorkoutGenerationAt: null,
              lastExerciseSwapAt: null,
            },
          })
        );
      }
    }

    await Promise.all(updates);

    // Return the fresh user details with recalculated quotas
    return this.getUserById(userId);
  }
}

