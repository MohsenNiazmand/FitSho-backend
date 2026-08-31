import { jest } from '@jest/globals';
import { ReminderDispatchService } from '../../../src/infrastructure/scheduler/ReminderDispatchService.js';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

describe('ReminderDispatchService', () => {
  it('dispatches notifications for due reminders once per dedupe key', async () => {
    const redis = {
      set: jest.fn().mockResolvedValue('OK'),
    };
    const notificationSender = {
      send: jest.fn().mockResolvedValue({ successCount: 1, failureCount: 0 }),
    };

    const service = new ReminderDispatchService({
      dietProfileRepository: {
        listAllWithMealSlots: jest.fn().mockResolvedValue([
          {
            userId: 'user-1',
            mealSlots: {
              breakfast: { enabled: true, time: '08:00' },
              morning_snack: { enabled: false, time: '11:00' },
              lunch: { enabled: false, time: '13:00' },
              afternoon_snack: { enabled: false, time: '16:00' },
              dinner: { enabled: false, time: '20:00' },
            },
          },
        ]),
      },
      dietPlanRepository: {
        findActiveByUserId: jest.fn().mockResolvedValue({ days: validWeeklyPlan.days }),
      },
      supplementRepository: {
        listActiveAll: jest.fn().mockResolvedValue([]),
      },
      fcmTokenRepository: {
        listByUserId: jest.fn().mockResolvedValue([{ token: 'device-token' }]),
      },
      notificationSender,
      redis,
    });

    // _markReminderIfNew uses Prisma directly; stub it for unit tests
    service._markReminderIfNew = jest.fn().mockResolvedValue(true);

    const now = new Date('2026-01-03T04:30:00.000Z');
    const result = await service.dispatchDueReminders(now);

    expect(result.dueCount).toBe(1);
    expect(result.sentCount).toBe(1);
    expect(notificationSender.send).toHaveBeenCalledTimes(1);
  });
});
