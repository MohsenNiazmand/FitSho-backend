import { jest } from '@jest/globals';
import { ValidationError, NotFoundError } from '../../../src/domain/errors/AppError.js';
import { SupplementService } from '../../../src/application/supplement/SupplementService.js';

const supplementRecord = {
  id: 'sup-1',
  userId: 'user-1',
  name: 'امگا ۳',
  dosageNote: 'یک عدد',
  times: ['08:00', '20:00'],
  linkedMealSlot: 'breakfast',
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

function makeService({ findResult = supplementRecord, listResult = [supplementRecord] } = {}) {
  const supplementRepository = {
    create: jest.fn().mockResolvedValue(supplementRecord),
    findByIdAndUserId: jest.fn().mockResolvedValue(findResult),
    update: jest.fn().mockResolvedValue(supplementRecord),
    delete: jest.fn().mockResolvedValue({ count: 1 }),
    listByUserId: jest.fn().mockResolvedValue(listResult),
  };

  const service = new SupplementService(supplementRepository);

  return { service, supplementRepository };
}

describe('SupplementService', () => {
  it('creates a supplement', async () => {
    const { service, supplementRepository } = makeService();

    const result = await service.addSupplement('user-1', {
      name: 'امگا ۳',
      dosageNote: 'یک عدد',
      times: ['08:00'],
      linkedMealSlot: 'breakfast',
    });

    expect(supplementRepository.create).toHaveBeenCalled();
    expect(result.name).toBe('امگا ۳');
  });

  it('lists supplements for a user', async () => {
    const { service } = makeService();

    const result = await service.listSupplements('user-1');

    expect(result).toHaveLength(1);
  });

  it('throws NotFoundError when updating missing supplement', async () => {
    const { service } = makeService({ findResult: null });

    await expect(service.updateSupplement('user-1', 'missing', { isActive: false })).rejects.toThrow(
      NotFoundError
    );
  });

  it('throws ValidationError for invalid times', async () => {
    const { service } = makeService();

    await expect(
      service.addSupplement('user-1', { name: 'امگا ۳', times: ['invalid'] })
    ).rejects.toThrow(ValidationError);
  });

  it('allows an empty times array when linked to a meal slot', async () => {
    const { service, supplementRepository } = makeService();

    await service.addSupplement('user-1', {
      name: 'کراتین',
      times: [],
      linkedMealSlot: 'lunch',
    });

    expect(supplementRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ times: [], linkedMealSlot: 'lunch' })
    );
  });

  it('allows times to be omitted entirely when linked to a meal slot', async () => {
    const { service, supplementRepository } = makeService();

    await service.addSupplement('user-1', { name: 'کراتین', linkedMealSlot: 'lunch' });

    expect(supplementRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ times: [], linkedMealSlot: 'lunch' })
    );
  });

  it('throws ValidationError when neither times nor linkedMealSlot is provided', async () => {
    const { service } = makeService();

    await expect(service.addSupplement('user-1', { name: 'کراتین', times: [] })).rejects.toThrow(
      ValidationError
    );
  });
});
