import { jest } from '@jest/globals';
import { GetWorkoutProfileUseCase } from '../../../src/application/workout/WorkoutProfileUseCases.js';
import { NotFoundError } from '../../../src/domain/errors/AppError.js';

describe('GetWorkoutProfileUseCase Unit Tests', () => {
  let useCase;
  let mockWorkoutProfileRepository;

  beforeEach(() => {
    mockWorkoutProfileRepository = {
      findByUserId: jest.fn(),
    };
    useCase = new GetWorkoutProfileUseCase(mockWorkoutProfileRepository);
  });

  test('should return formatted profile when found', async () => {
    const mockProfile = {
      id: 'prof_123',
      userId: 'user_123',
      disciplines: ['bodybuilding'],
      styles: { bodybuilding: 'full_body' },
      primaryGoal: 'muscle_gain',
      secondaryGoal: null,
      level: 'beginner',
      daysPerWeek: 3,
      sessionMinutes: 60,
      location: 'gym',
      equipment: ['dumbbell'],
      injuryAreas: [],
      medicalConditions: [],
      injuryNotes: null,
      painLevel: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockWorkoutProfileRepository.findByUserId.mockResolvedValue(mockProfile);

    const result = await useCase.execute('user_123');

    expect(result).toHaveProperty('id', 'prof_123');
    expect(result).toHaveProperty('disciplines', ['bodybuilding']);
    expect(result).toHaveProperty('primaryGoal', 'muscle_gain');
  });

  test('should throw NotFoundError when profile is missing', async () => {
    mockWorkoutProfileRepository.findByUserId.mockResolvedValue(null);

    await expect(useCase.execute('user_123')).rejects.toThrow(NotFoundError);
  });
});
