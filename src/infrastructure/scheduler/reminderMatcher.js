import { MEAL_SLOT_KEYS } from '../../application/dietProfile/dietProfileOptionsConfig.js';
import { MEAL_SLOT_LABELS, WEEK_DAYS } from '../../application/dietPlan/dietPlanConfig.js';
import { getTehranDateParts, TEHRAN_TIMEZONE } from '../../application/shared/tehranTime.js';

export { getTehranDateParts };

export function findDueMealReminders({ profiles, activePlansByUserId, supplements = [], now = new Date() }) {
  const { weekday, time, dateKey } = getTehranDateParts(now);
  const reminders = [];

  if (!weekday) {
    return reminders;
  }

  const linkedSupplementsBySlot = _indexLinkedSupplements(supplements);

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

      const linkedSupplements = linkedSupplementsBySlot.get(`${profile.userId}:${slot}`) ?? [];
      const body =
        linkedSupplements.length > 0
          ? `${meal.title}\nهمراه با: ${linkedSupplements.map(_describeSupplement).join('، ')}`
          : meal.title;

      reminders.push({
        userId: profile.userId,
        slot,
        title: meal.title,
        dedupeKey: `meal:${profile.userId}:${slot}:${dateKey}:${time}`,
        notification: {
          title: `وقت ${MEAL_SLOT_LABELS[slot]}`,
          body,
          data: {
            type: 'meal_reminder',
            slot,
            day: weekday,
            linkedSupplementIds: linkedSupplements.map((supplement) => supplement.id).join(','),
          },
        },
      });
    }
  }

  return reminders;
}

// Supplements pinned to a meal slot (no time of their own) ride along on that
// meal's reminder instead of getting a standalone schedule.
function _indexLinkedSupplements(supplements) {
  const map = new Map();

  for (const supplement of supplements) {
    if (!supplement.isActive || !supplement.linkedMealSlot) {
      continue;
    }

    const key = `${supplement.userId}:${supplement.linkedMealSlot}`;
    if (!map.has(key)) {
      map.set(key, []);
    }
    map.get(key).push(supplement);
  }

  return map;
}

function _describeSupplement(supplement) {
  return supplement.dosageNote ? `${supplement.name} (${supplement.dosageNote})` : supplement.name;
}

export function findDueSupplementReminders({ supplements, now = new Date() }) {
  const { time, dateKey } = getTehranDateParts(now);
  const reminders = [];

  for (const supplement of supplements) {
    if (!supplement.isActive || !Array.isArray(supplement.times) || supplement.times.length === 0) {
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
