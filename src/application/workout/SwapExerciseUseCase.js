import { randomUUID } from 'node:crypto';
import {
  NoAlternativeExerciseError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/AppError.js';
import { WorkoutRateLimitService } from '../rateLimit/WorkoutRateLimitService.js';
import { filterCatalog } from './exerciseFilter.js';
import prisma from '../../infrastructure/database/prisma.js';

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

  async execute(userId, planId, input) {
    const sessionId = input?.sessionId ?? input?.day;
    const itemId = input?.itemId;

    if (!sessionId || typeof sessionId !== 'string') {
      throw new ValidationError('SessionId is required');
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

    // 4. Find session and old exercise item
    const sessionsList = Array.isArray(plan.sessions)
      ? JSON.parse(JSON.stringify(plan.sessions))
      : (Array.isArray(plan.days) ? JSON.parse(JSON.stringify(plan.days)) : []);

    const sessionEntry = sessionsList.find((s) => s.sessionId === sessionId || s.day === sessionId);
    if (!sessionEntry) {
      throw new NotFoundError(`Session ${sessionId} not found in workout plan`);
    }

    let targetSection = null;
    let targetIndex = -1;
    let oldItem = null;

    for (const section of ['warmup', 'main', 'cooldown']) {
      if (Array.isArray(sessionEntry[section])) {
        const idx = sessionEntry[section].findIndex((it) => it.itemId === itemId);
        if (idx !== -1) {
          targetSection = section;
          targetIndex = idx;
          oldItem = sessionEntry[section][idx];
          break;
        }
      }
    }

    if (!oldItem || !targetSection || targetIndex === -1) {
      throw new NotFoundError('Exercise item not found in specified session');
    }

    // 5. Select alternative exercise candidate
    // 5. Select alternative exercise candidate
    const newCatalogItem = await this._selectCandidate({
      oldItem,
      sessionEntry,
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

    sessionEntry[targetSection][targetIndex] = newItem;
    await this.workoutPlanRepository.updateSessions(plan.id, sessionsList);

    // 8. Return result and updated quota
    const updatedProfile = await this.workoutProfileRepository.findByUserId(userId);
    const limits = this.workoutRateLimitService.calculateCurrentLimits(updatedProfile);

    return {
      item: newItem,
      remaining_exercise_swaps: limits.remaining_exercise_swaps,
    };
  }

  async _selectCandidate({ oldItem, sessionEntry, workoutProfile }) {
    // 1. Fetch DB item or find in allowed list by ID isn't directly available without DB fetch,
    // but we can just use the allowedExercises list which contains all allowed for this user.
    const allowedExercises = await filterCatalog(workoutProfile);

    // Collect used exerciseIds on this session to avoid duplicate exercises on the same session
    const usedIdsOnSession = new Set();
    for (const section of ['warmup', 'main', 'cooldown']) {
      if (Array.isArray(sessionEntry[section])) {
        sessionEntry[section].forEach((it) => {
          if (it.exerciseId) usedIdsOnSession.add(it.exerciseId);
        });
      }
    }

    // Available candidate pool (excluding old exerciseId and already used exerciseIds)
    const available = allowedExercises.filter(
      (ex) => ex.id !== oldItem.exerciseId && !usedIdsOnSession.has(ex.id)
    );

    // Fetch old catalog item from DB to know what we are replacing
    const oldCatalogItem = await prisma.exercise.findUnique({
      where: { key: oldItem.exerciseId }
    });

    if (!oldCatalogItem) {
      return null;
    }

    const candidates = available.filter(
      (ex) =>
        ex.primaryMuscle === oldCatalogItem.primaryMuscle && ex.category === oldCatalogItem.category
    );

    if (candidates.length === 0) {
      return null;
    }

    // Prefer same movement pattern if available
    const samePattern = candidates.filter((ex) => ex.pattern === oldCatalogItem.pattern);
    const pool = samePattern.length > 0 ? samePattern : candidates;

    return pool[Math.floor(Math.random() * pool.length)];
  }
}
