import { jest } from '@jest/globals';
import { AdminExerciseService } from '../../../src/application/admin/AdminExerciseService.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../src/domain/errors/AppError.js';

describe('AdminExerciseService', () => {
  let mockPrisma;
  let service;

  beforeEach(() => {
    mockPrisma = {
      exercise: {
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new AdminExerciseService(mockPrisma);
  });

  describe('listExercises', () => {
    it('returns exercises and pagination metadata', async () => {
      mockPrisma.exercise.count.mockResolvedValue(15);
      mockPrisma.exercise.findMany.mockResolvedValue([
        { id: 'e1', key: 'push_up', name: 'شنا سوئدی', category: 'bodyweight' },
      ]);

      const result = await service.listExercises({ page: 1, limit: 10, search: 'شنا' });

      expect(result.success).toBe(true);
      expect(result.exercises).toHaveLength(1);
      expect(result.pagination.total).toBe(15);
      expect(result.pagination.totalPages).toBe(2);
    });
  });

  describe('createExercise', () => {
    it('throws ValidationError when required fields are missing', async () => {
      await expect(service.createExercise({ name: 'Bench Press' })).rejects.toThrow(ValidationError);
    });

    it('throws ConflictError when exercise key already exists', async () => {
      mockPrisma.exercise.findUnique.mockResolvedValue({ id: 'existing', key: 'push_up' });

      await expect(
        service.createExercise({
          key: 'push_up',
          name: 'شنا',
          category: 'strength',
          pattern: 'push',
          primaryMuscle: 'chest',
        })
      ).rejects.toThrow(ConflictError);
    });

    it('throws ValidationError when levels contains elite or invalid value', async () => {
      mockPrisma.exercise.findUnique.mockResolvedValue(null);

      await expect(
        service.createExercise({
          key: 'bench_press',
          name: 'پرس سینه',
          category: 'strength',
          pattern: 'horizontal_push',
          primaryMuscle: 'chest',
          levels: ['advanced', 'elite'],
        })
      ).rejects.toThrow(/Invalid exercise level: elite/);
    });

    it('creates exercise successfully', async () => {
      mockPrisma.exercise.findUnique.mockResolvedValue(null);
      mockPrisma.exercise.create.mockResolvedValue({
        id: 'new_e1',
        key: 'bench_press',
        name: 'پرس سینه',
        category: 'strength',
        pattern: 'horizontal_push',
        primaryMuscle: 'chest',
        levels: ['beginner', 'intermediate', 'advanced'],
        gifUrl: 'https://example.com/bench.gif',
      });

      const result = await service.createExercise({
        key: 'bench_press',
        name: 'پرس سینه',
        category: 'strength',
        pattern: 'horizontal_push',
        primaryMuscle: 'chest',
        levels: ['beginner', 'intermediate', 'advanced'],
        gifUrl: 'https://example.com/bench.gif',
      });

      expect(result.success).toBe(true);
      expect(result.exercise.id).toBe('new_e1');
      expect(mockPrisma.exercise.create).toHaveBeenCalled();
    });
  });

  describe('updateExercise', () => {
    it('throws NotFoundError if exercise does not exist', async () => {
      mockPrisma.exercise.findUnique.mockResolvedValue(null);

      await expect(
        service.updateExercise('non_existent', { name: 'New Name' })
      ).rejects.toThrow(NotFoundError);
    });

    it('throws ConflictError if key change conflicts with another exercise', async () => {
      mockPrisma.exercise.findUnique
        .mockResolvedValueOnce({ id: 'e1', key: 'old_key' }) // existing exercise
        .mockResolvedValueOnce({ id: 'e2', key: 'conflict_key' }); // key conflict check

      await expect(
        service.updateExercise('e1', { key: 'conflict_key' })
      ).rejects.toThrow(ConflictError);
    });

    it('updates exercise successfully', async () => {
      mockPrisma.exercise.findUnique.mockResolvedValue({ id: 'e1', key: 'e1_key' });
      mockPrisma.exercise.update.mockResolvedValue({
        id: 'e1',
        key: 'e1_key',
        name: 'Updated Name',
        gifUrl: 'https://cdn.example.com/new.gif',
      });

      const result = await service.updateExercise('e1', {
        name: 'Updated Name',
        gifUrl: 'https://cdn.example.com/new.gif',
      });

      expect(result.success).toBe(true);
      expect(result.exercise.name).toBe('Updated Name');
      expect(result.exercise.gifUrl).toBe('https://cdn.example.com/new.gif');
    });

    it('throws ValidationError if update data has invalid or elite levels', async () => {
      mockPrisma.exercise.findUnique.mockResolvedValue({ id: 'e1', key: 'e1_key' });

      await expect(
        service.updateExercise('e1', { levels: ['elite'] })
      ).rejects.toThrow(/Invalid exercise level: elite/);
    });
  });
});
