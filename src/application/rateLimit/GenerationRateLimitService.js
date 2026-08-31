import { RateLimitExceededError } from '../../domain/errors/AppError.js';

const MAX_FULL_GENERATIONS = 3;
const FULL_GENERATION_WINDOW_DAYS = 7;

const MAX_MEAL_SWAPS = 5;

export class GenerationRateLimitService {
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

    const lastDate = new Date(last).toDateString();
    const todayDate = new Date().toDateString();
    return {
      count: profile.dailyMealSwapsCount ?? 0,
      isExpired: lastDate !== todayDate,
    };
  }
}
