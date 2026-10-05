import prisma from './prisma.js';
import { IUsageQuotaRepository } from '../../application/user/IUsageQuotaRepository.js';

export class UsageQuotaRepository extends IUsageQuotaRepository {
  async findByMobile(mobile) {
    return prisma.usageQuota.findUnique({ where: { mobile } });
  }

  async upsertQuota(mobile, quotaData, tx = prisma) {
    const client = tx ?? prisma;
    return client.usageQuota.upsert({
      where: { mobile },
      create: {
        mobile,
        fullDietGenerationsCount: quotaData.fullDietGenerationsCount ?? 0,
        lastFullDietGenerationAt: quotaData.lastFullDietGenerationAt ?? null,
        dailyMealSwapsCount: quotaData.dailyMealSwapsCount ?? 0,
        lastMealSwapAt: quotaData.lastMealSwapAt ?? null,
        fullWorkoutGenerationsCount: quotaData.fullWorkoutGenerationsCount ?? 0,
        lastFullWorkoutGenerationAt: quotaData.lastFullWorkoutGenerationAt ?? null,
        dailyExerciseSwapsCount: quotaData.dailyExerciseSwapsCount ?? 0,
        lastExerciseSwapAt: quotaData.lastExerciseSwapAt ?? null,
      },
      update: {
        fullDietGenerationsCount: quotaData.fullDietGenerationsCount,
        lastFullDietGenerationAt: quotaData.lastFullDietGenerationAt,
        dailyMealSwapsCount: quotaData.dailyMealSwapsCount,
        lastMealSwapAt: quotaData.lastMealSwapAt,
        fullWorkoutGenerationsCount: quotaData.fullWorkoutGenerationsCount,
        lastFullWorkoutGenerationAt: quotaData.lastFullWorkoutGenerationAt,
        dailyExerciseSwapsCount: quotaData.dailyExerciseSwapsCount,
        lastExerciseSwapAt: quotaData.lastExerciseSwapAt,
      },
    });
  }

  async deleteByMobile(mobile, tx = prisma) {
    const client = tx ?? prisma;
    return client.usageQuota.deleteMany({ where: { mobile } });
  }
}
