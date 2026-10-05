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

  it('recomputes meal calories from macros and discards stated AI calories (e.g. stated 747 vs 635)', async () => {
    const rawPlan = JSON.parse(JSON.stringify(validWeeklyPlan));
    // AI reports dinner as 747, but macros sum to 635 (4*35 + 4*63 + 9*27 = 140 + 252 + 243 = 635)
    rawPlan.days[0].meals.dinner.calories = 747;
    rawPlan.days[0].meals.dinner.proteinG = 35;
    rawPlan.days[0].meals.dinner.carbsG = 63;
    rawPlan.days[0].meals.dinner.fatG = 27;

    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: {
          choices: [{ message: { content: JSON.stringify(rawPlan) } }],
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

    expect(result.days[0].meals.dinner.calories).toBe(635);
  });
});
