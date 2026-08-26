import { ValidationError, NotFoundError } from '../../domain/errors/AppError.js';
import { MEAL_SLOT_KEYS } from './dietProfileOptionsConfig.js';
import { formatDietProfileForApi } from './formatDietProfileForApi.js';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class UpdateMealSlotsUseCase {
  constructor(dietProfileRepository) {
    this.dietProfileRepository = dietProfileRepository;
  }

  async execute(userId, input) {
    const profile = await this.dietProfileRepository.findByUserId(userId);

    if (!profile) {
      throw new NotFoundError('Diet profile not found');
    }

    const mealSlots = this._validate(input?.mealSlots);
    const updated = await this.dietProfileRepository.updateMealSlots(userId, mealSlots);

    return formatDietProfileForApi(updated);
  }

  _validate(mealSlots) {
    if (!mealSlots || typeof mealSlots !== 'object') {
      throw new ValidationError('mealSlots is required and must be an object');
    }

    const normalized = {};

    for (const key of MEAL_SLOT_KEYS) {
      const slot = mealSlots[key];

      if (slot === undefined) {
        throw new ValidationError(`mealSlots.${key} is required`);
      }

      if (!slot || typeof slot !== 'object') {
        throw new ValidationError(`mealSlots.${key} must be an object`);
      }

      if (typeof slot.enabled !== 'boolean') {
        throw new ValidationError(`mealSlots.${key}.enabled must be a boolean`);
      }

      if (typeof slot.time !== 'string' || !TIME_PATTERN.test(slot.time)) {
        throw new ValidationError(`mealSlots.${key}.time must be in HH:mm format`);
      }

      normalized[key] = {
        enabled: slot.enabled,
        time: slot.time,
      };
    }

    const enabledCount = MEAL_SLOT_KEYS.filter((key) => normalized[key].enabled).length;
    if (enabledCount === 0) {
      throw new ValidationError('At least one meal slot must be enabled');
    }

    return normalized;
  }
}
