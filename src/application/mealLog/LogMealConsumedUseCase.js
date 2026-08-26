import { ValidationError, NotFoundError } from '../../domain/errors/AppError.js';
import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';
import { WEEK_DAYS } from '../dietPlan/dietPlanConfig.js';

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

    let totalPlanned = 0;
    if (Array.isArray(activePlan.days)) {
      for (const dayEntry of activePlan.days) {
        if (dayEntry?.meals) {
          for (const slot of MEAL_SLOT_KEYS) {
            if (dayEntry.meals[slot] !== null) {
              totalPlanned++;
            }
          }
        }
      }
    }

    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    const day = startOfWeek.getDay();
    const diff = (day + 1) % 7;
    startOfWeek.setDate(startOfWeek.getDate() - diff);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);

    const totalConsumed = await this.mealLogRepository.countForRange(userId, startOfWeek, endOfWeek);
    const complianceRate = totalPlanned === 0 ? 0 : Math.round((totalConsumed / totalPlanned) * 100);

    return {
      complianceRate,
      totalPlanned,
      totalConsumed,
    };
  }
}
