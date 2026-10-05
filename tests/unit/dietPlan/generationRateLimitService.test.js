import { jest } from '@jest/globals';
import { GenerationRateLimitService } from '../../../src/application/rateLimit/GenerationRateLimitService.js';
import { RateLimitExceededError } from '../../../src/domain/errors/AppError.js';

describe('GenerationRateLimitService', () => {
  let service;
  let mockRepo;

  beforeEach(() => {
    service = new GenerationRateLimitService();
    mockRepo = {
      resetFullDietGenerations: jest.fn().mockResolvedValue(),
      incrementFullDietGenerations: jest.fn().mockResolvedValue(),
      resetMealSwaps: jest.fn().mockResolvedValue(),
      incrementMealSwaps: jest.fn().mockResolvedValue(),
    };
  });

  describe('Full diet generation rate limits', () => {
    it('assertFullGenerationAllowed allows generation when count is less than 3', () => {
      const profile = {
        userId: 'u1',
        fullDietGenerationsCount: 2,
        lastFullDietGenerationAt: new Date(),
      };
      expect(() => service.assertFullGenerationAllowed(profile)).not.toThrow();
    });

    it('assertFullGenerationAllowed throws RateLimitExceededError on fourth generation in 7-day window', () => {
      const profile = {
        userId: 'u1',
        fullDietGenerationsCount: 3,
        lastFullDietGenerationAt: new Date(),
      };
      expect(() => service.assertFullGenerationAllowed(profile)).toThrow(RateLimitExceededError);
    });

    it('assertFullGenerationAllowed allows generation when 7-day window has expired', () => {
      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      const profile = {
        userId: 'u1',
        fullDietGenerationsCount: 3,
        lastFullDietGenerationAt: eightDaysAgo,
      };
      expect(() => service.assertFullGenerationAllowed(profile)).not.toThrow();
    });

    it('checkAndTrackFullGeneration increments count and returns remaining generations', async () => {
      const profile = {
        userId: 'u1',
        fullDietGenerationsCount: 1,
        lastFullDietGenerationAt: new Date(),
      };
      const remaining = await service.checkAndTrackFullGeneration(profile, mockRepo);
      expect(mockRepo.incrementFullDietGenerations).toHaveBeenCalledWith('u1');
      expect(remaining).toBe(1); // 3 - (1 + 1) = 1
    });

    it('checkAndTrackFullGeneration resets window if expired', async () => {
      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      const profile = {
        userId: 'u1',
        fullDietGenerationsCount: 3,
        lastFullDietGenerationAt: eightDaysAgo,
      };
      const remaining = await service.checkAndTrackFullGeneration(profile, mockRepo);
      expect(mockRepo.resetFullDietGenerations).toHaveBeenCalledWith('u1');
      expect(remaining).toBe(2); // 3 - 1 = 2
    });
  });

  describe('Meal swap rate limits', () => {
    it('assertMealSwapAllowed allows swap when count is under 5', () => {
      const profile = {
        userId: 'u1',
        dailyMealSwapsCount: 4,
        lastMealSwapAt: new Date(),
      };
      expect(() => service.assertMealSwapAllowed(profile)).not.toThrow();
    });

    it('assertMealSwapAllowed throws when 5 swaps reached today', () => {
      const profile = {
        userId: 'u1',
        dailyMealSwapsCount: 5,
        lastMealSwapAt: new Date(),
      };
      expect(() => service.assertMealSwapAllowed(profile)).toThrow(RateLimitExceededError);
    });

    it('checkAndTrackMealSwap increments count', async () => {
      const profile = {
        userId: 'u1',
        dailyMealSwapsCount: 2,
        lastMealSwapAt: new Date(),
      };
      const remaining = await service.checkAndTrackMealSwap(profile, mockRepo);
      expect(mockRepo.incrementMealSwaps).toHaveBeenCalledWith('u1');
      expect(remaining).toBe(2); // 5 - 3 = 2
    });
  });
});
