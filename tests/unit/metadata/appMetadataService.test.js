import { jest } from '@jest/globals';
import { AppMetadataService } from '../../../src/application/AppMetadataService.js';
import { ValidationError, NotFoundError, ConflictError } from '../../../src/domain/errors/AppError.js';

describe('AppMetadataService Unit Tests', () => {
  let mockRepo;
  let service;

  beforeEach(() => {
    mockRepo = {
      getCurrentVersion: jest.fn(),
      bumpVersion: jest.fn(),
      getAllActive: jest.fn(),
      getByType: jest.fn(),
      findById: jest.fn(),
      findByTypeAndKey: jest.fn(),
      listAll: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      reorder: jest.fn(),
    };
    service = new AppMetadataService(mockRepo);
  });

  describe('getCatalog', () => {
    it('returns catalog when version is not provided', async () => {
      mockRepo.getCurrentVersion.mockResolvedValue({ version: 5, updatedAt: new Date() });
      mockRepo.getAllActive.mockResolvedValue({
        muscle_group: [{ key: 'chest', labelFa: 'سینه' }],
      });

      const res = await service.getCatalog();
      expect(res.upToDate).toBe(false);
      expect(res.version).toBe(5);
      expect(res.catalog.muscle_group).toHaveLength(1);
    });

    it('returns upToDate: true when clientVersion matches currentVersion', async () => {
      mockRepo.getCurrentVersion.mockResolvedValue({ version: 5, updatedAt: new Date() });

      const res = await service.getCatalog('5');
      expect(res.upToDate).toBe(true);
      expect(res.version).toBe(5);
      expect(mockRepo.getAllActive).not.toHaveBeenCalled();
    });

    it('returns new catalog when clientVersion is older', async () => {
      mockRepo.getCurrentVersion.mockResolvedValue({ version: 6, updatedAt: new Date() });
      mockRepo.getAllActive.mockResolvedValue({
        muscle_group: [{ key: 'chest', labelFa: 'سینه' }],
      });

      const res = await service.getCatalog('4');
      expect(res.upToDate).toBe(false);
      expect(res.version).toBe(6);
      expect(mockRepo.getAllActive).toHaveBeenCalled();
    });
  });

  describe('getByType', () => {
    it('throws ValidationError when type is missing or invalid', async () => {
      await expect(service.getByType('')).rejects.toThrow(ValidationError);
      await expect(service.getByType(null)).rejects.toThrow(ValidationError);
    });

    it('returns items from repository for valid type', async () => {
      mockRepo.getByType.mockResolvedValue([{ key: 'chest' }]);
      const items = await service.getByType('muscle_group');
      expect(items).toHaveLength(1);
      expect(mockRepo.getByType).toHaveBeenCalledWith('muscle_group', true);
    });
  });

  describe('getItemById', () => {
    it('throws NotFoundError when item is not found', async () => {
      mockRepo.findById.mockResolvedValue(null);
      await expect(service.getItemById('missing-id')).rejects.toThrow(NotFoundError);
    });

    it('returns item when found', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'item-1', key: 'chest' });
      const item = await service.getItemById('item-1');
      expect(item.id).toBe('item-1');
    });
  });

  describe('create', () => {
    it('throws ValidationError when required fields are missing', async () => {
      await expect(service.create({ type: 'muscle_group' })).rejects.toThrow(ValidationError);
      await expect(service.create({ type: 'muscle_group', key: 'chest' })).rejects.toThrow(ValidationError);
      await expect(service.create({ type: 'muscle_group', key: 'chest', labelFa: 'سینه' })).rejects.toThrow(ValidationError);
    });

    it('throws ConflictError when key in type already exists', async () => {
      mockRepo.findByTypeAndKey.mockResolvedValue({ id: 'existing', key: 'chest' });

      await expect(
        service.create({
          type: 'muscle_group',
          key: 'chest',
          labelFa: 'سینه',
          labelEn: 'Chest',
        })
      ).rejects.toThrow(ConflictError);
    });

    it('creates item successfully when data is valid', async () => {
      mockRepo.findByTypeAndKey.mockResolvedValue(null);
      mockRepo.create.mockResolvedValue({
        id: 'new-id',
        type: 'muscle_group',
        key: 'chest',
        labelFa: 'سینه',
        labelEn: 'Chest',
      });

      const result = await service.create({
        type: 'muscle_group',
        key: 'chest',
        labelFa: 'سینه',
        labelEn: 'Chest',
      });

      expect(result.id).toBe('new-id');
      expect(mockRepo.create).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('throws NotFoundError if item does not exist', async () => {
      mockRepo.findById.mockResolvedValue(null);
      await expect(service.update('missing-id', { labelFa: 'تغییر' })).rejects.toThrow(NotFoundError);
    });

    it('throws ConflictError if updating key collides with another item', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'item-1', type: 'muscle_group', key: 'chest' });
      mockRepo.findByTypeAndKey.mockResolvedValue({ id: 'item-2', type: 'muscle_group', key: 'back' });

      await expect(
        service.update('item-1', { key: 'back' })
      ).rejects.toThrow(ConflictError);
    });

    it('updates item successfully', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'item-1', type: 'muscle_group', key: 'chest' });
      mockRepo.update.mockResolvedValue({ id: 'item-1', labelFa: 'سینه ویرایش شده' });

      const result = await service.update('item-1', { labelFa: 'سینه ویرایش شده' });
      expect(result.labelFa).toBe('سینه ویرایش شده');
    });
  });

  describe('delete', () => {
    it('throws NotFoundError if item does not exist', async () => {
      mockRepo.findById.mockResolvedValue(null);
      await expect(service.delete('missing-id')).rejects.toThrow(NotFoundError);
    });

    it('deletes item successfully', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'item-1' });
      mockRepo.delete.mockResolvedValue({ id: 'item-1' });

      const result = await service.delete('item-1');
      expect(result.id).toBe('item-1');
      expect(mockRepo.delete).toHaveBeenCalledWith('item-1');
    });
  });

  describe('reorder', () => {
    it('throws ValidationError if orderedIds is invalid', async () => {
      await expect(service.reorder('muscle_group', [])).rejects.toThrow(ValidationError);
      await expect(service.reorder('muscle_group', null)).rejects.toThrow(ValidationError);
    });

    it('calls repository reorder', async () => {
      mockRepo.reorder.mockResolvedValue(true);
      const res = await service.reorder('muscle_group', ['id1', 'id2']);
      expect(res).toBe(true);
      expect(mockRepo.reorder).toHaveBeenCalledWith('muscle_group', ['id1', 'id2']);
    });
  });
});
