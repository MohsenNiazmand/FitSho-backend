import { RateLimitExceededError } from '../../domain/errors/AppError.js';
import { getTehranDateParts } from '../shared/tehranTime.js';

const MAX_FULL_GENERATIONS = 3;
const FULL_GENERATION_WINDOW_DAYS = 7;
const MAX_EXERCISE_SWAPS = 5;

export class WorkoutRateLimitService {
  /**
   * Throws when no generation is left, without consuming quota. Call before
   * the AI request so a failed generation never costs the user a slot.
   */
  assertFullGenerationAllowed(profile) {
    const { count, isExpired } = this._getFullGenerationState(profile);
    if (!isExpired && count >= MAX_FULL_GENERATIONS) {
      throw new RateLimitExceededError(
        'شما به حداکثر سقف مجاز دریافت برنامه تمرینی هفتگی (۳ بار در هفته) رسیده‌اید.'
      );
    }
  }

  /** Same as {@link assertFullGenerationAllowed} for exercise swaps. */
  assertExerciseSwapAllowed(profile) {
    const { count, isExpired } = this._getExerciseSwapState(profile);
    if (!isExpired && count >= MAX_EXERCISE_SWAPS) {
      throw new RateLimitExceededError(
        'شما به حداکثر سقف مجاز تعویض حرکت روزانه (۵ بار در روز) رسیده‌اید. فردا دوباره امتحان کنید.'
      );
    }
  }

  /**
   * Checks and enforces the 7-day full workout plan generation limit.
   * Returns remaining count after current generation.
   */
  async checkAndTrackFullGeneration(profile, workoutProfileRepository) {
    const { count, isExpired } = this._getFullGenerationState(profile);

    if (!isExpired && count >= MAX_FULL_GENERATIONS) {
      throw new RateLimitExceededError(
        'شما به حداکثر سقف مجاز دریافت برنامه تمرینی هفتگی (۳ بار در هفته) رسیده‌اید.'
      );
    }

    if (isExpired) {
      await workoutProfileRepository.resetFullWorkoutGenerations(profile.userId);
    } else {
      await workoutProfileRepository.incrementFullWorkoutGenerations(profile.userId);
    }

    const newCount = isExpired ? 1 : count + 1;
    return Math.max(0, MAX_FULL_GENERATIONS - newCount);
  }

  /**
   * Checks and enforces the daily exercise swap limit.
   * Returns remaining count after current swap.
   */
  async checkAndTrackExerciseSwap(profile, workoutProfileRepository) {
    const { count, isExpired } = this._getExerciseSwapState(profile);

    if (!isExpired && count >= MAX_EXERCISE_SWAPS) {
      throw new RateLimitExceededError(
        'شما به حداکثر سقف مجاز تعویض حرکت روزانه (۵ بار در روز) رسیده‌اید. فردا دوباره امتحان کنید.'
      );
    }

    if (isExpired) {
      await workoutProfileRepository.resetExerciseSwaps(profile.userId);
    } else {
      await workoutProfileRepository.incrementExerciseSwaps(profile.userId);
    }

    const newCount = isExpired ? 1 : count + 1;
    return Math.max(0, MAX_EXERCISE_SWAPS - newCount);
  }

  _getFullGenerationState(profile) {
    const last = profile.lastFullWorkoutGenerationAt;
    if (!last) {
      return { count: 0, isExpired: true };
    }

    const daysSinceLast = (Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24);
    const isExpired = daysSinceLast >= FULL_GENERATION_WINDOW_DAYS;
    return { count: profile.fullWorkoutGenerationsCount ?? 0, isExpired };
  }

  _getExerciseSwapState(profile) {
    const last = profile.lastExerciseSwapAt;
    if (!last) {
      return { count: 0, isExpired: true };
    }

    const lastDateKey = getTehranDateParts(new Date(last)).dateKey;
    const todayDateKey = getTehranDateParts().dateKey;
    return {
      count: profile.dailyExerciseSwapsCount ?? 0,
      isExpired: lastDateKey !== todayDateKey,
    };
  }

  /**
   * Read-only: calculates current remaining limits without any DB writes.
   */
  calculateCurrentLimits(profile) {
    if (!profile) {
      return {
        remaining_full_generations: MAX_FULL_GENERATIONS,
        remaining_exercise_swaps: MAX_EXERCISE_SWAPS,
      };
    }

    const { count: fullCount, isExpired: fullExpired } = this._getFullGenerationState(profile);
    const { count: swapCount, isExpired: swapExpired } = this._getExerciseSwapState(profile);

    return {
      remaining_full_generations: fullExpired
        ? MAX_FULL_GENERATIONS
        : Math.max(0, MAX_FULL_GENERATIONS - fullCount),
      remaining_exercise_swaps: swapExpired
        ? MAX_EXERCISE_SWAPS
        : Math.max(0, MAX_EXERCISE_SWAPS - swapCount),
    };
  }
}
