import prisma from './prisma.js';
import { IWorkoutProfileRepository } from '../../application/workout/IWorkoutProfileRepository.js';

export class WorkoutProfileRepository extends IWorkoutProfileRepository {
  async findByUserId(userId) {
    return prisma.workoutProfile.findUnique({ where: { userId } });
  }

  async upsert(userId, data) {
    return prisma.workoutProfile.upsert({
      where: { userId },
      create: {
        userId,
        ...data,
      },
      update: data,
    });
  }

  async incrementFullWorkoutGenerations(userId) {
    return prisma.workoutProfile.update({
      where: { userId },
      data: {
        fullWorkoutGenerationsCount: { increment: 1 },
        lastFullWorkoutGenerationAt: new Date(),
      },
    });
  }

  async resetFullWorkoutGenerations(userId) {
    return prisma.workoutProfile.update({
      where: { userId },
      data: {
        fullWorkoutGenerationsCount: 1,
        lastFullWorkoutGenerationAt: new Date(),
      },
    });
  }

  async incrementExerciseSwaps(userId) {
    return prisma.workoutProfile.update({
      where: { userId },
      data: {
        dailyExerciseSwapsCount: { increment: 1 },
        lastExerciseSwapAt: new Date(),
      },
    });
  }

  async resetExerciseSwaps(userId) {
    return prisma.workoutProfile.update({
      where: { userId },
      data: {
        dailyExerciseSwapsCount: 1,
        lastExerciseSwapAt: new Date(),
      },
    });
  }
}
