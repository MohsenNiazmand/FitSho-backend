import { MEAL_SLOT_KEYS } from '../../application/dietProfile/dietProfileOptionsConfig.js';
import { MEAL_SLOT_LABELS, WEEK_DAYS } from '../../application/dietPlan/dietPlanConfig.js';

const TEHRAN_TIMEZONE = 'Asia/Tehran';

export function getTehranDateParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TEHRAN_TIMEZONE,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const weekday = parts.find((part) => part.type === 'weekday')?.value?.toLowerCase();
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;

  return {
    weekday: mapWeekdayToPlanKey(weekday),
    time: `${hour}:${minute}`,
    dateKey: dateFormatter.format(date),
  };
}

function mapWeekdayToPlanKey(weekday) {
  const mapping = {
    saturday: 'saturday',
    sunday: 'sunday',
    monday: 'monday',
    tuesday: 'tuesday',
    wednesday: 'wednesday',
    thursday: 'thursday',
    friday: 'friday',
  };

  return mapping[weekday] ?? null;
}

export function findDueMealReminders({ profiles, activePlansByUserId, now = new Date() }) {
  const { weekday, time, dateKey } = getTehranDateParts(now);
  const reminders = [];

  if (!weekday) {
    return reminders;
  }

  for (const profile of profiles) {
    const mealSlots = profile.mealSlots ?? {};

    for (const slot of MEAL_SLOT_KEYS) {
      const slotConfig = mealSlots[slot];
      if (!slotConfig?.enabled || slotConfig.time !== time) {
        continue;
      }

      const plan = activePlansByUserId.get(profile.userId);
      const dayEntry = plan?.days?.find((entry) => entry.day === weekday);
      const meal = dayEntry?.meals?.[slot];

      if (!meal || typeof meal !== 'object' || !meal.title) {
        continue;
      }

      reminders.push({
        userId: profile.userId,
        slot,
        title: meal.title,
        dedupeKey: `meal:${profile.userId}:${slot}:${dateKey}:${time}`,
        notification: {
          title: `وقت ${MEAL_SLOT_LABELS[slot]}`,
          body: meal.title,
          data: {
            type: 'meal_reminder',
            slot,
            day: weekday,
          },
        },
      });
    }
  }

  return reminders;
}

export function findDueSupplementReminders({ supplements, now = new Date() }) {
  const { time, dateKey } = getTehranDateParts(now);
  const reminders = [];

  for (const supplement of supplements) {
    if (!supplement.isActive || !Array.isArray(supplement.times)) {
      continue;
    }

    if (!supplement.times.includes(time)) {
      continue;
    }

    reminders.push({
      userId: supplement.userId,
      supplementId: supplement.id,
      dedupeKey: `supplement:${supplement.userId}:${supplement.id}:${dateKey}:${time}`,
      notification: {
        title: 'یادآوری مکمل/دارو',
        body: supplement.dosageNote
          ? `${supplement.name} — ${supplement.dosageNote}`
          : supplement.name,
        data: {
          type: 'supplement_reminder',
          supplementId: supplement.id,
        },
      },
    });
  }

  return reminders;
}

export { WEEK_DAYS, TEHRAN_TIMEZONE };
