import { findDueMealReminders, findDueSupplementReminders } from '../../../src/infrastructure/scheduler/reminderMatcher.js';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

describe('reminderMatcher', () => {
  it('finds due meal reminders for enabled slots at the current time', () => {
    const profiles = [
      {
        userId: 'user-1',
        mealSlots: {
          breakfast: { enabled: true, time: '08:00' },
          morning_snack: { enabled: false, time: '11:00' },
          lunch: { enabled: true, time: '13:00' },
          afternoon_snack: { enabled: false, time: '16:00' },
          dinner: { enabled: true, time: '20:00' },
        },
      },
    ];

    const activePlansByUserId = new Map([
      ['user-1', { days: validWeeklyPlan.days }],
    ]);

    const now = new Date('2026-01-03T04:30:00.000Z'); // Saturday 08:00 in Tehran (UTC+3:30)

    const reminders = findDueMealReminders({ profiles, activePlansByUserId, now });

    expect(reminders).toHaveLength(1);
    expect(reminders[0].slot).toBe('breakfast');
    expect(reminders[0].title).toBe('saturday-breakfast');
  });

  it('includes a meal-linked supplement (no times of its own) in that meal reminder', () => {
    const profiles = [
      {
        userId: 'user-1',
        mealSlots: {
          breakfast: { enabled: true, time: '08:00' },
          morning_snack: { enabled: false, time: '11:00' },
          lunch: { enabled: true, time: '13:00' },
          afternoon_snack: { enabled: false, time: '16:00' },
          dinner: { enabled: true, time: '20:00' },
        },
      },
    ];

    const activePlansByUserId = new Map([['user-1', { days: validWeeklyPlan.days }]]);

    const supplements = [
      {
        id: 'sup-1',
        userId: 'user-1',
        name: 'کراتین',
        dosageNote: '۵ گرم',
        times: [],
        linkedMealSlot: 'breakfast',
        isActive: true,
      },
    ];

    const now = new Date('2026-01-03T04:30:00.000Z'); // Saturday 08:00 in Tehran

    const reminders = findDueMealReminders({ profiles, activePlansByUserId, supplements, now });

    expect(reminders).toHaveLength(1);
    expect(reminders[0].notification.body).toContain('کراتین (۵ گرم)');
    expect(reminders[0].notification.data.linkedSupplementIds).toBe('sup-1');
  });

  it('does not fire a standalone reminder for a meal-linked supplement with no times', () => {
    const supplements = [
      {
        id: 'sup-1',
        userId: 'user-1',
        name: 'کراتین',
        times: [],
        linkedMealSlot: 'breakfast',
        isActive: true,
      },
    ];

    const now = new Date('2026-01-03T04:30:00.000Z');

    const reminders = findDueSupplementReminders({ supplements, now });

    expect(reminders).toHaveLength(0);
  });

  it('finds due supplement reminders at matching times', () => {
    const supplements = [
      {
        id: 'sup-1',
        userId: 'user-1',
        name: 'ویتامین D',
        dosageNote: 'بعد از صبحانه',
        times: ['08:00'],
        isActive: true,
      },
    ];

    const now = new Date('2026-01-03T04:30:00.000Z');

    const reminders = findDueSupplementReminders({ supplements, now });

    expect(reminders).toHaveLength(1);
    expect(reminders[0].notification.body).toContain('ویتامین D');
  });
});
