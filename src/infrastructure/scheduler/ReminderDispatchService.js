import redisClient from '../redis/client.js';
import { findDueMealReminders, findDueSupplementReminders } from './reminderMatcher.js';

const REMINDER_TTL_SECONDS = 120;

export class ReminderDispatchService {
  constructor({
    dietProfileRepository,
    dietPlanRepository,
    supplementRepository,
    fcmTokenRepository,
    notificationSender,
    redis = redisClient,
  }) {
    this.dietProfileRepository = dietProfileRepository;
    this.dietPlanRepository = dietPlanRepository;
    this.supplementRepository = supplementRepository;
    this.fcmTokenRepository = fcmTokenRepository;
    this.notificationSender = notificationSender;
    this.redis = redis;
  }

  async dispatchDueReminders(now = new Date()) {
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
    const redisKey = `reminder:${dedupeKey}`;
    const result = await this.redis.set(redisKey, '1', { NX: true, EX: REMINDER_TTL_SECONDS });
    return result === 'OK';
  }
}
