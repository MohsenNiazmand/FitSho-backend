import { ISupplementRepository } from '../../application/supplement/ISupplementRepository.js';
import prisma from './prisma.js';

export class SupplementRepository extends ISupplementRepository {
  async create(supplement) {
    return prisma.supplement.create({
      data: {
        userId: supplement.userId,
        name: supplement.name,
        dosageNote: supplement.dosageNote,
        times: supplement.times,
        linkedMealSlot: supplement.linkedMealSlot,
        isActive: supplement.isActive ?? true,
      },
    });
  }

  async findByIdAndUserId(id, userId) {
    return prisma.supplement.findFirst({ where: { id, userId } });
  }

  async update(id, userId, data) {
    return prisma.supplement.update({
      where: { id, userId },
      data,
    });
  }

  async delete(id, userId) {
    return prisma.supplement.deleteMany({ where: { id, userId } });
  }

  async listByUserId(userId) {
    return prisma.supplement.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listActiveAll() {
    return prisma.supplement.findMany({ where: { isActive: true } });
  }
}
