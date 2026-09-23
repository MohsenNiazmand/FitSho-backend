import { jest } from '@jest/globals';
import { NotFoundError } from '../../../src/domain/errors/AppError.js';
import { DeleteAccountUseCase } from '../../../src/application/user/DeleteAccountUseCase.js';

const userRecord = {
  id: 'user-uuid-1',
  mobile: '09121234567',
  name: 'Ali',
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeUseCase({ findResult = userRecord, usageQuotaRepository = null } = {}) {
  const mockTx = {};
  const dbClient = {
    $transaction: jest.fn((callback) => callback(mockTx)),
  };

  const userRepository = {
    findById: jest.fn().mockResolvedValue(findResult),
    findByIdWithDietProfile: jest.fn().mockResolvedValue(findResult),
    deleteById: jest.fn().mockResolvedValue(findResult),
  };

  const quotaRepo = usageQuotaRepository ?? {
    upsertQuota: jest.fn().mockResolvedValue({}),
    findByMobile: jest.fn().mockResolvedValue(null),
  };

  const useCase = new DeleteAccountUseCase(userRepository, quotaRepo, dbClient);

  return { useCase, userRepository, usageQuotaRepository: quotaRepo, dbClient, mockTx };
}

describe('DeleteAccountUseCase', () => {
  it('deletes the user and returns a success result when user has no quota usage', async () => {
    const { useCase, userRepository, usageQuotaRepository, mockTx } = makeUseCase();

    const result = await useCase.execute('user-uuid-1');

    expect(userRepository.deleteById).toHaveBeenCalledWith('user-uuid-1', mockTx);
    expect(usageQuotaRepository.upsertQuota).not.toHaveBeenCalled();
    expect(result).toEqual({ success: true, message: 'Account deleted successfully' });
  });

  it('snapshots quota and deletes user when user has active quota usage', async () => {
    const genDate = new Date('2026-09-01T10:00:00Z');
    const swapDate = new Date('2026-09-01T12:00:00Z');
    const userWithQuota = {
      ...userRecord,
      dietProfile: {
        fullDietGenerationsCount: 2,
        lastFullDietGenerationAt: genDate,
        dailyMealSwapsCount: 4,
        lastMealSwapAt: swapDate,
      },
      workoutProfile: {
        fullWorkoutGenerationsCount: 1,
        lastFullWorkoutGenerationAt: genDate,
        dailyExerciseSwapsCount: 3,
        lastExerciseSwapAt: swapDate,
      },
    };

    const { useCase, userRepository, usageQuotaRepository, mockTx } = makeUseCase({
      findResult: userWithQuota,
    });

    const result = await useCase.execute('user-uuid-1');

    expect(usageQuotaRepository.upsertQuota).toHaveBeenCalledWith(
      '09121234567',
      {
        fullDietGenerationsCount: 2,
        lastFullDietGenerationAt: genDate,
        dailyMealSwapsCount: 4,
        lastMealSwapAt: swapDate,
        fullWorkoutGenerationsCount: 1,
        lastFullWorkoutGenerationAt: genDate,
        dailyExerciseSwapsCount: 3,
        lastExerciseSwapAt: swapDate,
      },
      mockTx
    );
    expect(userRepository.deleteById).toHaveBeenCalledWith('user-uuid-1', mockTx);
    expect(result).toEqual({ success: true, message: 'Account deleted successfully' });
  });

  it('throws NotFoundError when the user does not exist', async () => {
    const { useCase, userRepository, usageQuotaRepository } = makeUseCase({ findResult: null });

    await expect(useCase.execute('user-uuid-1')).rejects.toThrow(NotFoundError);
    expect(userRepository.deleteById).not.toHaveBeenCalled();
    expect(usageQuotaRepository.upsertQuota).not.toHaveBeenCalled();
  });
});
