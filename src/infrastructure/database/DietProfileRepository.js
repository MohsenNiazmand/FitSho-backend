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

  async listAllWithMealSlots() {
    return prisma.dietProfile.findMany();
  }
}
