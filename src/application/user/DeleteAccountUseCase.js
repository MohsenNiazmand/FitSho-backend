import { NotFoundError } from '../../domain/errors/AppError.js';
import prisma from '../../infrastructure/database/prisma.js';

export class DeleteAccountUseCase {
  constructor(userRepository, usageQuotaRepository = null, dbClient = prisma) {
    this.userRepository = userRepository;
    this.usageQuotaRepository = usageQuotaRepository;
    this.dbClient = dbClient;
  }

  async execute(userId) {
    const user = this.userRepository.findByIdWithDietProfile
      ? await this.userRepository.findByIdWithDietProfile(userId)
      : await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found');
    }

    const dietProfile = user.dietProfile;
    const hasQuotaUsage =
      dietProfile &&
      ((dietProfile.fullDietGenerationsCount ?? 0) > 0 ||
        (dietProfile.dailyMealSwapsCount ?? 0) > 0 ||
        dietProfile.lastFullDietGenerationAt != null ||
        dietProfile.lastMealSwapAt != null);

    const performDeletion = async (tx) => {
      if (hasQuotaUsage && this.usageQuotaRepository) {
        await this.usageQuotaRepository.upsertQuota(
          user.mobile,
          {
            fullDietGenerationsCount: dietProfile.fullDietGenerationsCount ?? 0,
            lastFullDietGenerationAt: dietProfile.lastFullDietGenerationAt ?? null,
            dailyMealSwapsCount: dietProfile.dailyMealSwapsCount ?? 0,
            lastMealSwapAt: dietProfile.lastMealSwapAt ?? null,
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
