import { IMealLogRepository } from '../../application/mealLog/IMealLogRepository.js';
import prisma from './prisma.js';

export class MealLogRepository extends IMealLogRepository {
  async create(log) {
    return prisma.mealLog.create({
      data: {
        userId: log.userId,
        slot: log.slot,
        day: log.day,
        title: log.title,
      },
    });
  }

  async findLatestByUserId(userId) {
    return prisma.mealLog.findFirst({
      where: { userId },
      orderBy: { consumedAt: 'desc' },
    });
  }

  async findForRange(userId, start, end) {
    return prisma.mealLog.findMany({
      where: {
        userId,
        consumedAt: {
          gte: start,
          lte: end,
        },
      },
      orderBy: { consumedAt: 'desc' },
    });
  }

  async countForRange(userId, start, end) {
    return prisma.mealLog.count({
      where: {
        userId,
        consumedAt: {
          gte: start,
          lte: end,
        },
      },
    });
  }
}
