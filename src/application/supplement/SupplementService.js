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

    if (!Array.isArray(times) || times.length === 0) {
      throw new ValidationError('times must be a non-empty array of HH:mm strings');
    }

    if (!times.every((time) => typeof time === 'string' && TIME_PATTERN.test(time))) {
      throw new ValidationError('times must contain valid HH:mm values');
    }

    if (linkedMealSlot !== undefined && linkedMealSlot !== null && linkedMealSlot !== '') {
      if (!MEAL_SLOT_KEYS.includes(linkedMealSlot)) {
        throw new ValidationError('linkedMealSlot is invalid');
      }
    }

    if (typeof isActive !== 'boolean') {
      throw new ValidationError('isActive must be a boolean');
    }

    return {
      name: normalizedName ?? input.name,
      dosageNote:
        typeof dosageNote === 'string' && dosageNote.trim().length > 0 ? dosageNote.trim() : null,
      times,
      linkedMealSlot:
        typeof linkedMealSlot === 'string' && linkedMealSlot.length > 0 ? linkedMealSlot : null,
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
