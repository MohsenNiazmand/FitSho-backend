import { AppMetadataRepository } from '../infrastructure/database/AppMetadataRepository.js';
import { ValidationError, NotFoundError, ConflictError } from '../domain/errors/AppError.js';

export const ALLOWED_METADATA_TYPES = [
  'muscle_group',
  'exercise_category',
  'movement_pattern',
  'workout_type',
  'equipment',
  'injury_type',
  'goal',
  'difficulty_level',
];

export class AppMetadataService {
  constructor(metadataRepository = new AppMetadataRepository()) {
    this.metadataRepository = metadataRepository;
  }

  async getCatalog(clientVersion = null) {
    const currentVersionInfo = await this.metadataRepository.getCurrentVersion();
    const currentVersion = currentVersionInfo.version;

    if (clientVersion !== null && clientVersion !== undefined) {
      const parsedClientVersion = parseInt(clientVersion, 10);
      if (!isNaN(parsedClientVersion) && parsedClientVersion === currentVersion) {
        return {
          upToDate: true,
          version: currentVersion,
          updatedAt: currentVersionInfo.updatedAt,
        };
      }
    }

    const catalog = await this.metadataRepository.getAllActive();

    return {
      upToDate: false,
      version: currentVersion,
      updatedAt: currentVersionInfo.updatedAt,
      catalog,
    };
  }

  async getCurrentVersion() {
    return this.metadataRepository.getCurrentVersion();
  }

  async getByType(type, onlyActive = true) {
    if (!type || typeof type !== 'string') {
      throw new ValidationError('نوع متادیتا معتبر نیست.');
    }
    return this.metadataRepository.getByType(type.trim(), onlyActive);
  }

  async getItemById(id) {
    const item = await this.metadataRepository.findById(id);
    if (!item) {
      throw new NotFoundError('آیتم متادیتا یافت نشد.');
    }
    return item;
  }

  async listAdmin({ type, isActive, search, page, limit } = {}) {
    return this.metadataRepository.listAll({ type, isActive, search, page, limit });
  }

  async create(data) {
    if (!data.type || typeof data.type !== 'string' || !data.type.trim()) {
      throw new ValidationError('نوع متادیتا (type) الزامی است.');
    }
    if (!data.key || typeof data.key !== 'string' || !data.key.trim()) {
      throw new ValidationError('کلید یکتا (key) الزامی است.');
    }
    if (!data.labelFa || typeof data.labelFa !== 'string' || !data.labelFa.trim()) {
      throw new ValidationError('عنوان فارسی (labelFa) الزامی است.');
    }
    if (!data.labelEn || typeof data.labelEn !== 'string' || !data.labelEn.trim()) {
      throw new ValidationError('عنوان انگلیسی (labelEn) الزامی است.');
    }

    const type = data.type.trim();
    const key = data.key.trim().toLowerCase();

    const existing = await this.metadataRepository.findByTypeAndKey(type, key);
    if (existing) {
      throw new ConflictError(`آیتم متادیتا با کلید "${key}" در دسته "${type}" قبلاً ثبت شده است.`);
    }

    return this.metadataRepository.create({
      type,
      key,
      labelFa: data.labelFa.trim(),
      labelEn: data.labelEn.trim(),
      icon: data.icon ? data.icon.trim() : null,
      order: typeof data.order === 'number' ? data.order : 0,
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      metadata: data.metadata || {},
    });
  }

  async update(id, data) {
    const existing = await this.metadataRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('آیتم متادیتا برای ویرایش یافت نشد.');
    }

    const nextType = data.type ? data.type.trim() : existing.type;
    const nextKey = data.key ? data.key.trim().toLowerCase() : existing.key;

    if (nextType !== existing.type || nextKey !== existing.key) {
      const conflict = await this.metadataRepository.findByTypeAndKey(nextType, nextKey);
      if (conflict && conflict.id !== id) {
        throw new ConflictError(`آیتم متادیتا با کلید "${nextKey}" در دسته "${nextType}" قبلاً ثبت شده است.`);
      }
    }

    const updatePayload = {};
    if (data.type !== undefined) updatePayload.type = nextType;
    if (data.key !== undefined) updatePayload.key = nextKey;
    if (data.labelFa !== undefined) updatePayload.labelFa = data.labelFa.trim();
    if (data.labelEn !== undefined) updatePayload.labelEn = data.labelEn.trim();
    if (data.icon !== undefined) updatePayload.icon = data.icon ? data.icon.trim() : null;
    if (data.order !== undefined) updatePayload.order = Number(data.order);
    if (data.isActive !== undefined) updatePayload.isActive = Boolean(data.isActive);
    if (data.metadata !== undefined) updatePayload.metadata = data.metadata;

    return this.metadataRepository.update(id, updatePayload);
  }

  async delete(id) {
    const existing = await this.metadataRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('آیتم متادیتا برای حذف یافت نشد.');
    }

    return this.metadataRepository.delete(id);
  }

  async reorder(type, orderedIds) {
    if (!type || typeof type !== 'string') {
      throw new ValidationError('نوع متادیتا (type) الزامی است.');
    }
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      throw new ValidationError('لیست شناسه‌های مرتب‌سازی (orderedIds) الزامی است.');
    }

    return this.metadataRepository.reorder(type.trim(), orderedIds);
  }
}
