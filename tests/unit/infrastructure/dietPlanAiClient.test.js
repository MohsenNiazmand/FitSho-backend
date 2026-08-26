import { jest } from '@jest/globals';
import { DietPlanAiClient } from '../../../src/infrastructure/ai/DietPlanAiClient.js';
import { validWeeklyPlan } from '../../fixtures/dietPlanFixtures.js';

describe('DietPlanAiClient', () => {
  it('validates and returns a normalized weekly plan', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: {
          choices: [{ message: { content: JSON.stringify(validWeeklyPlan) } }],
        },
      }),
    };

    const client = new DietPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
    });

    const result = await client.generate({ system: 'sys', user: 'usr' });

    expect(result.dailyCalorieTarget).toBe(2000);
    expect(result.days).toHaveLength(7);
  });
});
