import { IDietPlanRepository } from '../../application/dietPlan/IDietPlanRepository.js';
import prisma from './prisma.js';

export class DietPlanRepository extends IDietPlanRepository {
  async create(plan) {
    return prisma.dietPlan.create({
      data: {
        userId: plan.userId,
        status: plan.status ?? 'active',
        dailyCalorieTarget: plan.dailyCalorieTarget,
        days: plan.days,
      },
    });
  }

  async findActiveByUserId(userId) {
    return prisma.dietPlan.findFirst({
      where: { userId, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async archiveActiveByUserId(userId) {
    const result = await prisma.dietPlan.updateMany({
      where: { userId, status: 'active' },
      data: { status: 'archived' },
    });

    return result.count;
  }

  async listByUserId(userId, { page, limit }) {
    const skip = (page - 1) * limit;
    const where = { userId };

    const [items, total] = await Promise.all([
      prisma.dietPlan.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.dietPlan.count({ where }),
    ]);

    return { items, total };
  }

  async deleteById(id, userId) {
    const plan = await prisma.dietPlan.findFirst({
      where: { id, userId },
    });

    if (!plan) {
      return false;
    }

    await prisma.dietPlan.delete({
      where: { id },
    });

    return true;
  }
}
