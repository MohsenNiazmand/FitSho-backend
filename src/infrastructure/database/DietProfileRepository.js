import prisma from './prisma.js';
import { IDietProfileRepository } from '../../application/dietProfile/IDietProfileRepository.js';
import { DEFAULT_MEAL_SLOTS } from '../../application/dietProfile/dietProfileOptionsConfig.js';

export class DietProfileRepository extends IDietProfileRepository {
  async findByUserId(userId) {
    return prisma.dietProfile.findUnique({ where: { userId } });
  }

  async upsert(userId, data) {
    return prisma.dietProfile.upsert({
      where: { userId },
      create: {
        userId,
        ...data,
        mealSlots: data.mealSlots ?? DEFAULT_MEAL_SLOTS,
      },
      update: data,
    });
  }

  async updateMealSlots(userId, mealSlots) {
    return prisma.dietProfile.update({
      where: { userId },
      data: { mealSlots },
    });
  }

  async incrementFullDietGenerations(userId) {
    return prisma.dietProfile.update({
      where: { userId },
      data: {
        fullDietGenerationsCount: { increment: 1 },
        lastFullDietGenerationAt: new Date(),
      },
    });
  }

  async resetFullDietGenerations(userId) {
    return prisma.dietProfile.update({
      where: { userId },
      data: {
        fullDietGenerationsCount: 1,
        lastFullDietGenerationAt: new Date(),
      },
    });
  }

  async incrementMealSwaps(userId) {
    return prisma.dietProfile.update({
      where: { userId },
      data: {
        dailyMealSwapsCount: { increment: 1 },
        lastMealSwapAt: new Date(),
      },
    });
  }

  async resetMealSwaps(userId) {
    return prisma.dietProfile.update({
      where: { userId },
      data: {
        dailyMealSwapsCount: 1,
        lastMealSwapAt: new Date(),
      },
    });
  }

  async listAllWithMealSlots() {
    return prisma.dietProfile.findMany();
  }
}
