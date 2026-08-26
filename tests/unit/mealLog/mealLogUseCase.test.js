import { jest } from '@jest/globals';
import { ValidationError, NotFoundError } from '../../../src/domain/errors/AppError.js';
import { UpdateMealSlotsUseCase } from '../../../src/application/dietProfile/UpdateMealSlotsUseCase.js';
import {
  GetLastMealUseCase,
  LogMealConsumedUseCase,
} from '../../../src/application/mealLog/LogMealConsumedUseCase.js';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

const validMealSlots = {
  breakfast: { enabled: true, time: '08:00' },
  morning_snack: { enabled: false, time: '11:00' },
  lunch: { enabled: true, time: '13:00' },
  afternoon_snack: { enabled: false, time: '16:00' },
  dinner: { enabled: true, time: '20:00' },
};

describe('UpdateMealSlotsUseCase', () => {
  it('updates meal slots when profile exists', async () => {
    const dietProfileRepository = {
      findByUserId: jest.fn().mockResolvedValue({ id: 'p1' }),
      updateMealSlots: jest.fn().mockResolvedValue({
        id: 'p1',
        mealSlots: validMealSlots,
      }),
    };
    const useCase = new UpdateMealSlotsUseCase(dietProfileRepository);

    const result = await useCase.execute('user-1', { mealSlots: validMealSlots });

    expect(dietProfileRepository.updateMealSlots).toHaveBeenCalledWith('user-1', validMealSlots);
    expect(result.mealSlots).toEqual(validMealSlots);
  });

  it('throws when all slots are disabled', async () => {
    const dietProfileRepository = {
      findByUserId: jest.fn().mockResolvedValue({ id: 'p1' }),
    };
    const useCase = new UpdateMealSlotsUseCase(dietProfileRepository);
    const disabled = Object.fromEntries(
      Object.keys(validMealSlots).map((key) => [key, { enabled: false, time: '08:00' }])
    );

    await expect(useCase.execute('user-1', { mealSlots: disabled })).rejects.toThrow(
      ValidationError
    );
  });
});

describe('LogMealConsumedUseCase', () => {
  it('logs meal title from active plan', async () => {
    const mealLogRepository = {
      create: jest.fn().mockResolvedValue({
        id: 'log-1',
        slot: 'breakfast',
        day: 'saturday',
        title: 'saturday-breakfast',
        consumedAt: new Date('2026-01-01T08:00:00.000Z'),
      }),
    };
    const dietPlanRepository = {
      findActiveByUserId: jest.fn().mockResolvedValue({
        days: validWeeklyPlan.days,
      }),
    };
    const useCase = new LogMealConsumedUseCase(mealLogRepository, dietPlanRepository);

    const result = await useCase.execute('user-1', { slot: 'breakfast', day: 'saturday' });

    expect(result.mealTitle).toBe('saturday-breakfast');
    expect(result.day).toBe('saturday');
  });
});

describe('GetLastMealUseCase', () => {
  it('returns latest meal log', async () => {
    const mealLogRepository = {
      findLatestByUserId: jest.fn().mockResolvedValue({
        id: 'log-1',
        slot: 'lunch',
        day: 'saturday',
        title: 'ناهار',
        consumedAt: new Date('2026-01-01T13:00:00.000Z'),
      }),
    };
    const useCase = new GetLastMealUseCase(mealLogRepository);

    const result = await useCase.execute('user-1');

    expect(result.mealTitle).toBe('ناهار');
  });

  it('throws NotFoundError when no logs exist', async () => {
    const mealLogRepository = {
      findLatestByUserId: jest.fn().mockResolvedValue(null),
    };
    const useCase = new GetLastMealUseCase(mealLogRepository);

    await expect(useCase.execute('user-1')).rejects.toThrow(NotFoundError);
  });
});
