import cron from 'node-cron';
import { DietProfileRepository } from '../database/DietProfileRepository.js';
import { DietPlanRepository } from '../database/DietPlanRepository.js';
import { SupplementRepository } from '../database/SupplementRepository.js';
import { FcmTokenRepository } from '../database/FcmTokenRepository.js';
import { createNotificationSender } from '../notifications/notificationSenderFactory.js';
import { ReminderDispatchService } from './ReminderDispatchService.js';
import { TEHRAN_TIMEZONE } from './reminderMatcher.js';

let scheduledTask = null;

export function startReminderScheduler() {
  if (process.env.NODE_ENV === 'test') {
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  const dispatchService = new ReminderDispatchService({
    dietProfileRepository: new DietProfileRepository(),
    dietPlanRepository: new DietPlanRepository(),
    supplementRepository: new SupplementRepository(),
    fcmTokenRepository: new FcmTokenRepository(),
    notificationSender: createNotificationSender(),
  });

  scheduledTask = cron.schedule(
    '* * * * *',
    async () => {
      try {
        await dispatchService.dispatchDueReminders();
      } catch (error) {
        console.error('Reminder scheduler tick failed', error);
      }
    },
    { timezone: TEHRAN_TIMEZONE }
  );

  return scheduledTask;
}

export function stopReminderScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

export function createReminderDispatchService(overrides = {}) {
  return new ReminderDispatchService({
    dietProfileRepository: overrides.dietProfileRepository ?? new DietProfileRepository(),
    dietPlanRepository: overrides.dietPlanRepository ?? new DietPlanRepository(),
    supplementRepository: overrides.supplementRepository ?? new SupplementRepository(),
    fcmTokenRepository: overrides.fcmTokenRepository ?? new FcmTokenRepository(),
    notificationSender: overrides.notificationSender ?? createNotificationSender(),
    redis: overrides.redis,
  });
}
