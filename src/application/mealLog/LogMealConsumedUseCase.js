import { ValidationError, NotFoundError } from '../../domain/errors/AppError.js';
import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';
import { WEEK_DAYS } from '../dietPlan/dietPlanConfig.js';
import { getTehranDateParts } from '../shared/tehranTime.js';

function toMealLogResponse(log) {
  return {
    id: log.id,
    slot: log.slot,
    day: log.day,
    mealTitle: log.title,
    loggedAt: log.consumedAt,
  };
}

export class LogMealConsumedUseCase {
  constructor(mealLogRepository, dietPlanRepository) {
    this.mealLogRepository = mealLogRepository;
    this.dietPlanRepository = dietPlanRepository;
  }

  async execute(userId, input) {
    const slot = this._validateSlot(input?.slot);
    const day = this._validateDay(input?.day);
    const titleOverride =
      typeof input?.title === 'string' && input.title.trim().length > 0
        ? input.title.trim()
        : null;

    const activePlan = await this.dietPlanRepository.findActiveByUserId(userId);
    if (!activePlan) {
      throw new NotFoundError('Active diet plan not found');
    }

    const title = titleOverride ?? this._resolveMealTitle(activePlan, day, slot);

    if (!title) {
      throw new ValidationError('No meal found for the given day and slot');
    }

    const saved = await this.mealLogRepository.create({
      userId,
      slot,
      day,
      title,
    });

    return toMealLogResponse(saved);
  }

  _validateSlot(slot) {
    if (typeof slot !== 'string' || !MEAL_SLOT_KEYS.includes(slot)) {
      throw new ValidationError('slot is invalid');
    }

    return slot;
  }

  _validateDay(day) {
    if (typeof day !== 'string' || !WEEK_DAYS.includes(day)) {
      throw new ValidationError('day is invalid');
    }

    return day;
  }

  _resolveMealTitle(plan, day, slot) {
    const dayEntry = Array.isArray(plan.days) ? plan.days.find((entry) => entry.day === day) : null;
    const meal = dayEntry?.meals?.[slot];

    if (!meal || typeof meal !== 'object') {
      return null;
    }

    return typeof meal.title === 'string' ? meal.title.trim() : null;
  }
}

export class GetLastMealUseCase {
  constructor(mealLogRepository) {
    this.mealLogRepository = mealLogRepository;
  }

  async execute(userId) {
    const lastMeal = await this.mealLogRepository.findLatestByUserId(userId);

    if (!lastMeal) {
      throw new NotFoundError('No meal log found');
    }

    return toMealLogResponse(lastMeal);
  }
}

export class GetTodayMealLogsUseCase {
  constructor(mealLogRepository) {
    this.mealLogRepository = mealLogRepository;
  }

  async execute(userId) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    const logs = await this.mealLogRepository.findForRange(userId, startOfDay, endOfDay);

    return logs.map(toMealLogResponse);
  }
}

export class GetMealLogStatsUseCase {
  constructor(mealLogRepository, dietPlanRepository) {
    this.mealLogRepository = mealLogRepository;
    this.dietPlanRepository = dietPlanRepository;
  }

  async execute(userId) {
    const activePlan = await this.dietPlanRepository.findActiveByUserId(userId);
    if (!activePlan) {
      return { complianceRate: 0, totalPlanned: 0, totalConsumed: 0 };
    }

    const plannedSlotsByDay = this._plannedSlotsByDay(activePlan);
    const elapsedDays = this._elapsedDaysThisWeek(activePlan.createdAt);

    const { startOfWeek, endOfWeek } = this._currentWeekRange();
    const logs = await this.mealLogRepository.findForRange(userId, startOfWeek, endOfWeek);
    const consumedSlotsByDay = this._distinctSlotsByDay(logs);

    let totalPlanned = 0;
    let totalConsumed = 0;

    for (const day of elapsedDays) {
      const plannedSlots = plannedSlotsByDay.get(day);
      if (!plannedSlots || plannedSlots.size === 0) {
        continue;
      }

      const consumedSlots = consumedSlotsByDay.get(day) ?? new Set();
      const matched = [...consumedSlots].filter((slot) => plannedSlots.has(slot)).length;

      totalPlanned += plannedSlots.size;
      totalConsumed += Math.min(matched, plannedSlots.size);
    }

    const complianceRate = totalPlanned === 0 ? 0 : Math.round((totalConsumed / totalPlanned) * 100);

    return {
      complianceRate,
      totalPlanned,
      totalConsumed,
    };
  }

  // Only slots the plan actually has for that day count as "planned" — this is
  // what keeps repeated taps on the same slot, or logs for a day that has not
  // happened yet, from ever pushing the rate above 100%.
  _plannedSlotsByDay(plan) {
    const map = new Map();

    if (!Array.isArray(plan.days)) {
      return map;
    }

    for (const dayEntry of plan.days) {
      if (!dayEntry?.day || !dayEntry.meals) {
        continue;
      }

      const slots = new Set(
        MEAL_SLOT_KEYS.filter(
          (slot) => dayEntry.meals[slot] !== null && dayEntry.meals[slot] !== undefined
        )
      );
      map.set(dayEntry.day, slots);
    }

    return map;
  }

  _distinctSlotsByDay(logs) {
    const map = new Map();

    for (const log of logs) {
      if (!map.has(log.day)) {
        map.set(log.day, new Set());
      }
      map.get(log.day).add(log.slot);
    }

    return map;
  }

  // Only days from the start of the week up to and including today count —
  // days that have not happened yet cannot be "complied with" one way or
  // another, so they must not dilute the rate. Days before the active plan
  // even existed must not count either, otherwise a plan generated mid-week
  // (or today) is unfairly penalized for days the user had nothing to follow.
  _elapsedDaysThisWeek(planCreatedAt) {
    const { weekday: today, dateKey: todayKey } = getTehranDateParts();
    const todayIndex = WEEK_DAYS.indexOf(today);
    if (todayIndex === -1) {
      return WEEK_DAYS;
    }

    const startOfWeekKey = this._dateKeyMinusDays(todayKey, todayIndex);
    const createdParts = getTehranDateParts(new Date(planCreatedAt));
    const createdThisWeek = createdParts.dateKey && createdParts.dateKey >= startOfWeekKey;
    const startIndex = createdThisWeek ? WEEK_DAYS.indexOf(createdParts.weekday) : 0;

    return WEEK_DAYS.slice(startIndex === -1 ? 0 : startIndex, todayIndex + 1);
  }

  _dateKeyMinusDays(dateKey, days) {
    const [year, month, day] = dateKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() - days);
    return date.toISOString().slice(0, 10);
  }

  _currentWeekRange() {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    const day = startOfWeek.getDay();
    const diff = (day + 1) % 7;
    startOfWeek.setDate(startOfWeek.getDate() - diff);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);

    return { startOfWeek, endOfWeek };
  }
}
