import { NotFoundError } from '../../domain/errors/AppError.js';
import prisma from '../../infrastructure/database/prisma.js';

export class DeleteAccountUseCase {
  constructor(userRepository, usageQuotaRepository = null, dbClient = prisma) {
    this.userRepository = userRepository;
    this.usageQuotaRepository = usageQuotaRepository;
    this.dbClient = dbClient;
  }

  async execute(userId) {
    const user = this.userRepository.findByIdWithProfiles
      ? await this.userRepository.findByIdWithProfiles(userId)
      : this.userRepository.findByIdWithDietProfile
      ? await this.userRepository.findByIdWithDietProfile(userId)
      : await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found');
    }

    const dietProfile = user.dietProfile;
    const workoutProfile = user.workoutProfile;

    const hasDietUsage =
      dietProfile &&
      ((dietProfile.fullDietGenerationsCount ?? 0) > 0 ||
        (dietProfile.dailyMealSwapsCount ?? 0) > 0 ||
        dietProfile.lastFullDietGenerationAt != null ||
        dietProfile.lastMealSwapAt != null);

    const hasWorkoutUsage =
      workoutProfile &&
      ((workoutProfile.fullWorkoutGenerationsCount ?? 0) > 0 ||
        (workoutProfile.dailyExerciseSwapsCount ?? 0) > 0 ||
        workoutProfile.lastFullWorkoutGenerationAt != null ||
        workoutProfile.lastExerciseSwapAt != null);

    const hasQuotaUsage = hasDietUsage || hasWorkoutUsage;

    const performDeletion = async (tx) => {
      if (hasQuotaUsage && this.usageQuotaRepository) {
        await this.usageQuotaRepository.upsertQuota(
          user.mobile,
          // A missing profile leaves its fields undefined so Prisma keeps the
          // quota saved by an earlier deletion instead of resetting it to 0.
          {
            ...(dietProfile && {
              fullDietGenerationsCount: dietProfile.fullDietGenerationsCount ?? 0,
              lastFullDietGenerationAt: dietProfile.lastFullDietGenerationAt ?? null,
              dailyMealSwapsCount: dietProfile.dailyMealSwapsCount ?? 0,
              lastMealSwapAt: dietProfile.lastMealSwapAt ?? null,
            }),
            ...(workoutProfile && {
              fullWorkoutGenerationsCount: workoutProfile.fullWorkoutGenerationsCount ?? 0,
              lastFullWorkoutGenerationAt: workoutProfile.lastFullWorkoutGenerationAt ?? null,
              dailyExerciseSwapsCount: workoutProfile.dailyExerciseSwapsCount ?? 0,
              lastExerciseSwapAt: workoutProfile.lastExerciseSwapAt ?? null,
            }),
          },
          tx
        );
      }

      await this.userRepository.deleteById(userId, tx);
    };

    if (this.dbClient?.$transaction) {
      await this.dbClient.$transaction(async (tx) => {
        await performDeletion(tx);
      });
    } else {
      await performDeletion(null);
    }

    return { success: true, message: 'Account deleted successfully' };
  }
}
