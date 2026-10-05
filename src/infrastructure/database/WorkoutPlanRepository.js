import prisma from './prisma.js';
import { IWorkoutPlanRepository } from '../../application/workout/IWorkoutPlanRepository.js';

export class WorkoutPlanRepository extends IWorkoutPlanRepository {
  async create(plan) {
    return prisma.workoutPlan.create({
      data: {
        userId: plan.userId,
        status: plan.status ?? 'active',
        profileSnapshot: plan.profileSnapshot,
        summary: plan.summary,
        notes: plan.notes,
        sessions: plan.sessions,
      },
    });
  }

  async findActiveByUserId(userId) {
    return prisma.workoutPlan.findFirst({
      where: { userId, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async archiveActiveByUserId(userId) {
    const result = await prisma.workoutPlan.updateMany({
      where: { userId, status: 'active' },
      data: { status: 'archived' },
    });

    return result.count;
  }

  async listByUserId(userId, { page = 1, limit = 10 }) {
    const skip = (page - 1) * limit;
    const where = { userId };

    const [items, total] = await Promise.all([
      prisma.workoutPlan.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.workoutPlan.count({ where }),
    ]);

    return { items, total };
  }

  async deleteById(id, userId) {
    const plan = await prisma.workoutPlan.findFirst({
      where: { id, userId },
    });

    if (!plan) {
      return false;
    }

    await prisma.workoutPlan.delete({
      where: { id },
    });

    return true;
  }

  async updateSessions(id, sessions) {
    return prisma.workoutPlan.update({
      where: { id },
      data: { sessions },
    });
  }

  // Backward compatibility alias if needed
  async updateDays(id, days) {
    return this.updateSessions(id, days);
  }
}
