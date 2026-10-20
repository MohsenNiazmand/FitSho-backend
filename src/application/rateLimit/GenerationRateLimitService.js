import { RateLimitExceededError } from '../../domain/errors/AppError.js';
import { getTehranDateParts } from '../shared/tehranTime.js';

const MAX_FULL_GENERATIONS = 3;
const FULL_GENERATION_WINDOW_DAYS = 7;

const MAX_MEAL_SWAPS = 5;

export class GenerationRateLimitService {
  /**
   * Throws RateLimitExceededError when no full diet generation is left in the
   * 7-day window, without consuming quota or performing DB writes.
   * Call before AI request.
   */
  assertFullGenerationAllowed(profile) {
    const { count, isExpired } = this._getFullGenerationState(profile);

    if (!isExpired && count >= MAX_FULL_GENERATIONS) {
      throw new RateLimitExceededError(
        `شما در این هفته ۳ بار رژیم خود را تغییر داده‌اید. لطفاً تا هفته آینده صبر کنید.`
      );
    }
  }

  /**
   * Throws RateLimitExceededError when no meal swaps are left today (Tehran time),
   * without consuming quota. Call before AI request.
   */
  assertMealSwapAllowed(profile) {
    const { count, isExpired } = this._getMealSwapState(profile);

    if (!isExpired && count >= MAX_MEAL_SWAPS) {
      throw new RateLimitExceededError(
        `شما امروز ۵ بار وعده غذایی خود را تغییر داده‌اید. فردا دوباره امتحان کنید.`
      );
    }
  }

  /**
   * Checks and enforces the 7-day full diet generation limit.
   * Returns remaining count after the current generation.
   */
  async checkAndTrackFullGeneration(profile, dietProfileRepository) {
    const { count, isExpired } = this._getFullGenerationState(profile);

    if (!isExpired && count >= MAX_FULL_GENERATIONS) {
      throw new RateLimitExceededError(
        `شما در این هفته ۳ بار رژیم خود را تغییر داده‌اید. لطفاً تا هفته آینده صبر کنید.`
      );
    }

    if (isExpired) {
      await dietProfileRepository.resetFullDietGenerations(profile.userId);
    } else {
      await dietProfileRepository.incrementFullDietGenerations(profile.userId);
    }

    const newCount = isExpired ? 1 : count + 1;
    return Math.max(0, MAX_FULL_GENERATIONS - newCount);
  }

  /**
   * Checks and enforces the daily meal swap limit.
   * Returns remaining count after the current swap.
   */
  async checkAndTrackMealSwap(profile, dietProfileRepository) {
    const { count, isExpired } = this._getMealSwapState(profile);

    if (!isExpired && count >= MAX_MEAL_SWAPS) {
      throw new RateLimitExceededError(
        `شما امروز ۵ بار وعده غذایی خود را تغییر داده‌اید. فردا دوباره امتحان کنید.`
      );
    }

    if (isExpired) {
      await dietProfileRepository.resetMealSwaps(profile.userId);
    } else {
      await dietProfileRepository.incrementMealSwaps(profile.userId);
    }

    const newCount = isExpired ? 1 : count + 1;
    return Math.max(0, MAX_MEAL_SWAPS - newCount);
  }

  _getFullGenerationState(profile) {
    const last = profile.lastFullDietGenerationAt;
    if (!last) {
      return { count: 0, isExpired: true };
    }

    const daysSinceLast = (Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24);
    const isExpired = daysSinceLast >= FULL_GENERATION_WINDOW_DAYS;
    return { count: profile.fullDietGenerationsCount ?? 0, isExpired };
  }

  _getMealSwapState(profile) {
    const last = profile.lastMealSwapAt;
    if (!last) {
      return { count: 0, isExpired: true };
    }

    // The daily quota resets at Tehran midnight, not the server's.
    const lastDateKey = getTehranDateParts(new Date(last)).dateKey;
    const todayDateKey = getTehranDateParts().dateKey;
    return {
      count: profile.dailyMealSwapsCount ?? 0,
      isExpired: lastDateKey !== todayDateKey,
    };
  }

  /**
   * Read-only: calculates current remaining limits without any DB writes.
   * Safe to call from GET endpoints on app startup.
   * @param {object|null} profile - the DietProfile record from DB
   * @returns {{ remaining_full_generations: number, remaining_meal_swaps: number }}
   */
  calculateCurrentLimits(profile) {
    if (!profile) {
      return {
        remaining_full_generations: MAX_FULL_GENERATIONS,
        remaining_meal_swaps: MAX_MEAL_SWAPS,
      };
    }

    const { count: fullCount, isExpired: fullExpired } = this._getFullGenerationState(profile);
    const { count: swapCount, isExpired: swapExpired } = this._getMealSwapState(profile);

    return {
      remaining_full_generations: fullExpired
        ? MAX_FULL_GENERATIONS
        : Math.max(0, MAX_FULL_GENERATIONS - fullCount),
      remaining_meal_swaps: swapExpired
        ? MAX_MEAL_SWAPS
        : Math.max(0, MAX_MEAL_SWAPS - swapCount),
    };
  }
}
