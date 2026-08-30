import prisma from '../database/prisma.js';
import { findDueMealReminders, findDueSupplementReminders } from './reminderMatcher.js';

const REMINDER_TTL_SECONDS = 120;

export class ReminderDispatchService {
  constructor({
    dietProfileRepository,
    dietPlanRepository,
    supplementRepository,
    fcmTokenRepository,
    notificationSender,
  }) {
    this.dietProfileRepository = dietProfileRepository;
    this.dietPlanRepository = dietPlanRepository;
    this.supplementRepository = supplementRepository;
    this.fcmTokenRepository = fcmTokenRepository;
    this.notificationSender = notificationSender;
  }

  async dispatchDueReminders(now = new Date()) {
    // Optional: Clean up old logs (older than 5 mins)
    try {
      await prisma.reminderLog.deleteMany({
        where: {
          sentAt: { lt: new Date(Date.now() - 300000) },
        },
      });
    } catch (e) {
      // Ignore
    }
    const profiles = await this.dietProfileRepository.listAllWithMealSlots();
    const activePlansByUserId = new Map();

    const plans = await Promise.all(
      profiles.map((profile) => this.dietPlanRepository.findActiveByUserId(profile.userId))
    );

    profiles.forEach((profile, index) => {
      const plan = plans[index];
      if (plan) {
        activePlansByUserId.set(profile.userId, plan);
      }
    });

    const supplements = await this.supplementRepository.listActiveAll();
    const mealReminders = findDueMealReminders({ profiles, activePlansByUserId, supplements, now });
    const supplementReminders = findDueSupplementReminders({ supplements, now });
    const reminders = [...mealReminders, ...supplementReminders];

    let sentCount = 0;

    for (const reminder of reminders) {
      const shouldSend = await this._markReminderIfNew(reminder.dedupeKey);
      if (!shouldSend) {
        continue;
      }

      const tokens = await this.fcmTokenRepository.listByUserId(reminder.userId);
      const tokenValues = tokens.map((entry) => entry.token);

      if (tokenValues.length === 0) {
        continue;
      }

      const result = await this.notificationSender.send({
        tokens: tokenValues,
        title: reminder.notification.title,
        body: reminder.notification.body,
        data: reminder.notification.data,
      });

      await this._pruneStaleTokens(reminder.userId, result?.invalidTokens);

      sentCount += 1;
    }

    return { sentCount, dueCount: reminders.length };
  }

  async _pruneStaleTokens(userId, invalidTokens) {
    if (!Array.isArray(invalidTokens) || invalidTokens.length === 0) {
      return;
    }

    await Promise.all(
      invalidTokens.map((token) => this.fcmTokenRepository.deleteByUserAndToken(userId, token))
    );
  }

  async _markReminderIfNew(dedupeKey) {
    try {
      await prisma.reminderLog.create({
        data: { dedupeKey },
      });
      return true;
    } catch (error) {
      // If P2002 (Unique constraint failed), it means it's not new
      if (error.code === 'P2002') {
        return false;
      }
      throw error;
    }
  }
}
