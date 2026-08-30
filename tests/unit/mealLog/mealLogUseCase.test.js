import { jest } from '@jest/globals';
import { ValidationError, NotFoundError } from '../../../src/domain/errors/AppError.js';
import { UpdateMealSlotsUseCase } from '../../../src/application/dietProfile/UpdateMealSlotsUseCase.js';
import {
  GetLastMealUseCase,
  GetMealLogStatsUseCase,
  LogMealConsumedUseCase,
} from '../../../src/application/mealLog/LogMealConsumedUseCase.js';
import { getTehranDateParts } from '../../../src/application/shared/tehranTime.js';
import { WEEK_DAYS } from '../../../src/application/dietPlan/dietPlanConfig.js';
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

describe('GetMealLogStatsUseCase', () => {
  const { weekday: today } = getTehranDateParts();
  const MEAL_SLOT_KEYS = ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner'];

  function buildPlanWithTodayOnly(enabledSlots, createdAt = '2000-01-01T00:00:00.000Z') {
    return {
      createdAt,
      days: WEEK_DAYS.map((day) => ({
        day,
        meals: Object.fromEntries(
          MEAL_SLOT_KEYS.map((slot) => [
            slot,
            day === today && enabledSlots.includes(slot) ? { title: `${day}-${slot}` } : null,
          ])
        ),
      })),
    };
  }

  function buildPlanEveryDay(enabledSlots, createdAt) {
    return {
      createdAt,
      days: WEEK_DAYS.map((day) => ({
        day,
        meals: Object.fromEntries(
          MEAL_SLOT_KEYS.map((slot) => [
            slot,
            enabledSlots.includes(slot) ? { title: `${day}-${slot}` } : null,
          ])
        ),
      })),
    };
  }

  it('caps a repeatedly-logged slot at its single planned occurrence (no >100% rates)', async () => {
    const dietPlanRepository = {
      findActiveByUserId: jest
        .fn()
        .mockResolvedValue(buildPlanWithTodayOnly(['breakfast', 'lunch', 'afternoon_snack', 'dinner'])),
    };
    const mealLogRepository = {
      findForRange: jest.fn().mockResolvedValue([
        { day: today, slot: 'breakfast' },
        { day: today, slot: 'breakfast' },
        { day: today, slot: 'breakfast' },
        { day: today, slot: 'breakfast' },
      ]),
    };
    const useCase = new GetMealLogStatsUseCase(mealLogRepository, dietPlanRepository);

    const result = await useCase.execute('user-1');

    expect(result.totalPlanned).toBe(4);
    expect(result.totalConsumed).toBe(1);
    expect(result.complianceRate).toBe(25);
    expect(result.complianceRate).toBeLessThanOrEqual(100);
  });

  it('returns 100% when every planned slot for elapsed days is logged exactly once', async () => {
    const dietPlanRepository = {
      findActiveByUserId: jest
        .fn()
        .mockResolvedValue(buildPlanWithTodayOnly(['breakfast', 'lunch'])),
    };
    const mealLogRepository = {
      findForRange: jest.fn().mockResolvedValue([
        { day: today, slot: 'breakfast' },
        { day: today, slot: 'lunch' },
      ]),
    };
    const useCase = new GetMealLogStatsUseCase(mealLogRepository, dietPlanRepository);

    const result = await useCase.execute('user-1');

    expect(result.totalPlanned).toBe(2);
    expect(result.totalConsumed).toBe(2);
    expect(result.complianceRate).toBe(100);
  });

  it('ignores logs for slots the plan does not have that day', async () => {
    const dietPlanRepository = {
      findActiveByUserId: jest.fn().mockResolvedValue(buildPlanWithTodayOnly(['breakfast'])),
    };
    const mealLogRepository = {
      findForRange: jest.fn().mockResolvedValue([
        { day: today, slot: 'breakfast' },
        { day: today, slot: 'dinner' },
      ]),
    };
    const useCase = new GetMealLogStatsUseCase(mealLogRepository, dietPlanRepository);

    const result = await useCase.execute('user-1');

    expect(result.totalPlanned).toBe(1);
    expect(result.totalConsumed).toBe(1);
    expect(result.complianceRate).toBe(100);
  });

  it('does not count days before the active plan was created', async () => {
    // Plan has 3 meals/day, every day of the week (a recurring weekly template),
    // but was only generated today — earlier days this week must not count as
    // "missed" since the user had no plan to follow then.
    const dietPlanRepository = {
      findActiveByUserId: jest
        .fn()
        .mockResolvedValue(buildPlanEveryDay(['breakfast', 'lunch', 'dinner'], new Date().toISOString())),
    };
    const mealLogRepository = {
      findForRange: jest.fn().mockResolvedValue([
        { day: today, slot: 'breakfast' },
        { day: today, slot: 'lunch' },
        { day: today, slot: 'dinner' },
      ]),
    };
    const useCase = new GetMealLogStatsUseCase(mealLogRepository, dietPlanRepository);

    const result = await useCase.execute('user-1');

    expect(result.totalPlanned).toBe(3);
    expect(result.totalConsumed).toBe(3);
    expect(result.complianceRate).toBe(100);
  });

  it('returns zeros when there is no active plan', async () => {
    const dietPlanRepository = { findActiveByUserId: jest.fn().mockResolvedValue(null) };
    const mealLogRepository = { findForRange: jest.fn() };
    const useCase = new GetMealLogStatsUseCase(mealLogRepository, dietPlanRepository);

    const result = await useCase.execute('user-1');

    expect(result).toEqual({ complianceRate: 0, totalPlanned: 0, totalConsumed: 0 });
    expect(mealLogRepository.findForRange).not.toHaveBeenCalled();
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
