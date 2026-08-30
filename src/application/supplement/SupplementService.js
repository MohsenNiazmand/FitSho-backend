import { ValidationError, NotFoundError } from '../../domain/errors/AppError.js';
import { PersianTextGuard } from '../shared/PersianTextGuard.js';
import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';
import { DIET_TEXT_MAX_LENGTH } from '../dietProfile/dietProfileOptionsConfig.js';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class SupplementService {
  constructor(supplementRepository, persianTextGuard = new PersianTextGuard()) {
    this.supplementRepository = supplementRepository;
    this.persianTextGuard = persianTextGuard;
  }

  async addSupplement(userId, input) {
    const data = this._validateInput(input, { requireName: true });
    const saved = await this.supplementRepository.create({ userId, ...data });
    return this._toResponse(saved);
  }

  async updateSupplement(userId, supplementId, input) {
    const existing = await this.supplementRepository.findByIdAndUserId(supplementId, userId);
    if (!existing) {
      throw new NotFoundError('Supplement not found');
    }

    const data = this._validateInput({ ...existing, ...input }, { requireName: false });
    const saved = await this.supplementRepository.update(supplementId, userId, data);
    return this._toResponse(saved);
  }

  async removeSupplement(userId, supplementId) {
    const existing = await this.supplementRepository.findByIdAndUserId(supplementId, userId);
    if (!existing) {
      throw new NotFoundError('Supplement not found');
    }

    await this.supplementRepository.delete(supplementId, userId);
    return { success: true, message: 'Supplement removed successfully' };
  }

  async listSupplements(userId) {
    const items = await this.supplementRepository.listByUserId(userId);
    return items.map((item) => this._toResponse(item));
  }

  _validateInput(input, { requireName }) {
    const name = input?.name;
    const dosageNote = input?.dosageNote;
    const times = input?.times;
    const linkedMealSlot = input?.linkedMealSlot;
    const isActive = input?.isActive ?? true;

    if (requireName) {
      if (typeof name !== 'string' || name.trim().length === 0) {
        throw new ValidationError('name is required and must be a non-empty string');
      }
    } else if (name !== undefined && (typeof name !== 'string' || name.trim().length === 0)) {
      throw new ValidationError('name must be a non-empty string');
    }

    if (dosageNote !== undefined && dosageNote !== null && dosageNote !== '') {
      if (typeof dosageNote !== 'string') {
        throw new ValidationError('dosageNote must be a string');
      }

      if (dosageNote.trim().length > DIET_TEXT_MAX_LENGTH) {
        throw new ValidationError(`dosageNote must be at most ${DIET_TEXT_MAX_LENGTH} characters`);
      }

      this.persianTextGuard.validate([dosageNote.trim()]);
    }

    const normalizedName =
      typeof name === 'string' && name.trim().length > 0 ? name.trim() : undefined;
    if (normalizedName) {
      this.persianTextGuard.validate([normalizedName]);
    }

    const hasLinkedMealSlot =
      linkedMealSlot !== undefined && linkedMealSlot !== null && linkedMealSlot !== '';

    if (hasLinkedMealSlot && !MEAL_SLOT_KEYS.includes(linkedMealSlot)) {
      throw new ValidationError('linkedMealSlot is invalid');
    }

    // times is only required when the supplement has no meal to piggyback on —
    // a supplement pinned to a meal slot is reminded as part of that meal's
    // own notification instead of getting a separate schedule.
    if (times !== undefined && times !== null && !Array.isArray(times)) {
      throw new ValidationError('times must be an array of HH:mm strings');
    }

    const normalizedTimes = Array.isArray(times) ? times : [];

    if (!normalizedTimes.every((time) => typeof time === 'string' && TIME_PATTERN.test(time))) {
      throw new ValidationError('times must contain valid HH:mm values');
    }

    if (normalizedTimes.length === 0 && !hasLinkedMealSlot) {
      throw new ValidationError('Provide either times or a linkedMealSlot');
    }

    if (typeof isActive !== 'boolean') {
      throw new ValidationError('isActive must be a boolean');
    }

    return {
      name: normalizedName ?? input.name,
      dosageNote:
        typeof dosageNote === 'string' && dosageNote.trim().length > 0 ? dosageNote.trim() : null,
      times: normalizedTimes,
      linkedMealSlot: hasLinkedMealSlot ? linkedMealSlot : null,
      isActive,
    };
  }

  _toResponse(supplement) {
    return {
      id: supplement.id,
      name: supplement.name,
      dosageNote: supplement.dosageNote,
      times: supplement.times,
      linkedMealSlot: supplement.linkedMealSlot,
      isActive: supplement.isActive,
      createdAt: supplement.createdAt,
      updatedAt: supplement.updatedAt,
    };
  }
}
