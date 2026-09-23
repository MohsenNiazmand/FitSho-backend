import { randomUUID } from 'node:crypto';
import {
  NoAlternativeExerciseError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/AppError.js';
import { WorkoutRateLimitService } from '../rateLimit/WorkoutRateLimitService.js';
import { EXERCISE_CATALOG } from './exerciseCatalog.js';
import { filterCatalog } from './exerciseFilter.js';

export class SwapExerciseUseCase {
  constructor(
    workoutPlanRepository,
    workoutProfileRepository,
    workoutRateLimitService = new WorkoutRateLimitService()
  ) {
    this.workoutPlanRepository = workoutPlanRepository;
    this.workoutProfileRepository = workoutProfileRepository;
    this.workoutRateLimitService = workoutRateLimitService;
  }

  async execute(userId, planId, { day, itemId }) {
    if (!day || typeof day !== 'string') {
      throw new ValidationError('Day is required');
    }
    if (!itemId || typeof itemId !== 'string') {
      throw new ValidationError('ItemId is required');
    }

    // 1. Fetch workout plan and verify active status and ownership
    const plan = await this.workoutPlanRepository.findActiveByUserId(userId);
    if (!plan || plan.id !== planId) {
      throw new NotFoundError('Active workout plan not found');
    }

    // 2. Fetch workout profile
    const workoutProfile = await this.workoutProfileRepository.findByUserId(userId);
    if (!workoutProfile) {
      throw new ValidationError('Complete your workout profile first');
    }

    // 3. Rate limit check only — quota is consumed once a swap actually happens
    this.workoutRateLimitService.assertExerciseSwapAllowed(workoutProfile);

    // 4. Find day and old exercise item
    const daysList = Array.isArray(plan.days) ? JSON.parse(JSON.stringify(plan.days)) : [];
    const dayEntry = daysList.find((d) => d.day === day);
    if (!dayEntry) {
      throw new NotFoundError(`Day ${day} not found in workout plan`);
    }

    let targetSection = null;
    let targetIndex = -1;
    let oldItem = null;

    for (const section of ['warmup', 'main', 'cooldown']) {
      if (Array.isArray(dayEntry[section])) {
        const idx = dayEntry[section].findIndex((it) => it.itemId === itemId);
        if (idx !== -1) {
          targetSection = section;
          targetIndex = idx;
          oldItem = dayEntry[section][idx];
          break;
        }
      }
    }

    if (!oldItem || !targetSection || targetIndex === -1) {
      throw new NotFoundError('Exercise item not found in specified day');
    }

    // 5. Select alternative exercise candidate
    const newCatalogItem = this._selectCandidate({
      oldItem,
      dayEntry,
      workoutProfile,
    });

    if (!newCatalogItem) {
      throw new NoAlternativeExerciseError();
    }

    // 6. Build new exercise item
    const newItem = {
      itemId: randomUUID(),
      exerciseId: newCatalogItem.id,
      name: newCatalogItem.name,
      sets: oldItem.sets,
      reps: oldItem.reps,
      durationSec: oldItem.durationSec,
      restSec: oldItem.restSec,
      rpe: oldItem.rpe,
      notes: newCatalogItem.cue || oldItem.notes,
    };

    // 7. Consume quota, update plan JSON and persist
    await this.workoutRateLimitService.checkAndTrackExerciseSwap(
      workoutProfile,
      this.workoutProfileRepository
    );

    dayEntry[targetSection][targetIndex] = newItem;
    await this.workoutPlanRepository.updateDays(plan.id, daysList);

    // 8. Return result and updated quota
    const updatedProfile = await this.workoutProfileRepository.findByUserId(userId);
    const limits = this.workoutRateLimitService.calculateCurrentLimits(updatedProfile);

    return {
      item: newItem,
      remaining_exercise_swaps: limits.remaining_exercise_swaps,
    };
  }

  _selectCandidate({ oldItem, dayEntry, workoutProfile }) {
    const oldCatalogItem = EXERCISE_CATALOG.find((ex) => ex.id === oldItem.exerciseId);

    const allowedExercises = filterCatalog(workoutProfile);

    // Collect used exerciseIds on this day to avoid duplicate exercises on the same day
    const usedIdsOnDay = new Set();
    for (const section of ['warmup', 'main', 'cooldown']) {
      if (Array.isArray(dayEntry[section])) {
        dayEntry[section].forEach((it) => {
          if (it.exerciseId) usedIdsOnDay.add(it.exerciseId);
        });
      }
    }

    // Available candidate pool (excluding old exerciseId and already used exerciseIds)
    const available = allowedExercises.filter(
      (ex) => ex.id !== oldItem.exerciseId && !usedIdsOnDay.has(ex.id)
    );

    if (available.length === 0) {
      return null;
    }

    if (!oldCatalogItem) {
      // Fallback: pick any available exercise
      return available[Math.floor(Math.random() * available.length)];
    }

    // 1. Strict match: same primaryMuscle AND same category
    let candidates = available.filter(
      (ex) =>
        ex.primaryMuscle === oldCatalogItem.primaryMuscle && ex.category === oldCatalogItem.category
    );

    // 2. Fallback: same primaryMuscle
    if (candidates.length === 0) {
      candidates = available.filter((ex) => ex.primaryMuscle === oldCatalogItem.primaryMuscle);
    }

    // 3. Fallback: same category
    if (candidates.length === 0) {
      candidates = available.filter((ex) => ex.category === oldCatalogItem.category);
    }

    if (candidates.length === 0) {
      return null;
    }

    // Prefer same movement pattern if available
    const samePattern = candidates.filter((ex) => ex.pattern === oldCatalogItem.pattern);
    const pool = samePattern.length > 0 ? samePattern : candidates;

    return pool[Math.floor(Math.random() * pool.length)];
  }
}
