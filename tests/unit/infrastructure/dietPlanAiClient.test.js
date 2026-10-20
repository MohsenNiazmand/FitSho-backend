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

  describe('retry behavior', () => {
    const okResponse = {
      data: { choices: [{ message: { content: JSON.stringify(validWeeklyPlan) } }] },
    };
    const makeClient = (post, extra = {}) =>
      new DietPlanAiClient({
        apiKey: 'test-key',
        baseURL: 'https://api.test',
        model: 'test-model',
        httpClient: { post },
        sleep: jest.fn().mockResolvedValue(undefined),
        ...extra,
      });
    const networkError = (code = 'ECONNRESET') => Object.assign(new Error('Client network socket disconnected'), { code });

    it('retries transient network errors up to 3 attempts with growing delay', async () => {
      const post = jest
        .fn()
        .mockRejectedValueOnce(networkError())
        .mockRejectedValueOnce(networkError())
        .mockResolvedValueOnce(okResponse);
      const client = makeClient(post);

      const result = await client.generate({ system: 's', user: 'u' });

      expect(post).toHaveBeenCalledTimes(3);
      expect(client.sleep).toHaveBeenNthCalledWith(1, 1000);
      expect(client.sleep).toHaveBeenNthCalledWith(2, 2000);
      expect(result.days).toHaveLength(7);
    });

    it('fails with ExternalServiceError after 3 network failures', async () => {
      const post = jest.fn().mockRejectedValue(networkError());
      const client = makeClient(post);

      await expect(client.generate({ system: 's', user: 'u' })).rejects.toThrow(
        'Failed to reach AI API for diet plan'
      );
      expect(post).toHaveBeenCalledTimes(3);
    });

    it('retries 5xx/429 responses but not 4xx client errors', async () => {
      const serverError = Object.assign(new Error('boom'), { response: { status: 503 } });
      const post = jest.fn().mockRejectedValueOnce(serverError).mockResolvedValueOnce(okResponse);
      await makeClient(post).generate({ system: 's', user: 'u' });
      expect(post).toHaveBeenCalledTimes(2);

      const unauthorized = Object.assign(new Error('unauthorized'), { response: { status: 401 } });
      const post401 = jest.fn().mockRejectedValue(unauthorized);
      await expect(makeClient(post401).generate({ system: 's', user: 'u' })).rejects.toThrow();
      expect(post401).toHaveBeenCalledTimes(1);
    });

    it('retries invalid JSON once without delay', async () => {
      const post = jest
        .fn()
        .mockResolvedValueOnce({ data: { choices: [{ message: { content: 'not json' } }] } })
        .mockResolvedValueOnce(okResponse);
      const client = makeClient(post);

      await client.generate({ system: 's', user: 'u' });

      expect(post).toHaveBeenCalledTimes(2);
      expect(client.sleep).not.toHaveBeenCalled();
    });
  });
});
