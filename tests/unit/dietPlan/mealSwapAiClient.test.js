import { MealSwapAiClient } from '../../../src/infrastructure/ai/MealSwapAiClient.js';
import { ExternalServiceError } from '../../../src/domain/errors/AppError.js';

describe('MealSwapAiClient', () => {
  it('throws ExternalServiceError when apiKey is missing', async () => {
    const client = new MealSwapAiClient({ apiKey: null });
    await expect(client.generate({ system: 'sys', user: 'usr' })).rejects.toThrow(
      ExternalServiceError
    );
  });

  it('normalizes numbers, recomputes calories from 4P+4C+9F, and returns meal', async () => {
    const rawMealContent = JSON.stringify({
      title: 'جوجه کباب با برنج کته پخته',
      description: 'توضیحات وعده',
      ingredients: [
        { name: 'برنج کته پخته', amount: '۱۵۰', unit: 'گرم' },
        { name: 'سینه مرغ کبابی پخته', amount: 120, unit: 'گرم' },
      ],
      calories: 700,
      proteinG: '35',
      carbsG: 50,
      fatG: 10,
    });

    const httpClient = {
      post: async () => {
        return {
          data: {
            choices: [
              {
                message: {
                  content: rawMealContent,
                },
              },
            ],
          },
        };
      },
    };

    const client = new MealSwapAiClient({
      apiKey: 'test-key',
      httpClient,
    });

    const meal = await client.generate({ system: 'sys', user: 'usr' });

    // 35*4 + 50*4 + 10*9 = 140 + 200 + 90 = 430
    expect(meal.calories).toBe(430);
    expect(meal.proteinG).toBe(35);
    expect(meal.carbsG).toBe(50);
    expect(meal.fatG).toBe(10);
    expect(meal.ingredients[0].amount).toBe(150);
  });

  it('throws ExternalServiceError when AI response is invalid JSON', async () => {
    const httpClient = {
      post: async () => {
        return {
          data: {
            choices: [{ message: { content: 'not-json' } }],
          },
        };
      },
    };

    const client = new MealSwapAiClient({ apiKey: 'test-key', httpClient });
    await expect(client.generate({ system: 'sys', user: 'usr' })).rejects.toThrow(
      'AI returned invalid JSON'
    );
  });

  it('throws ExternalServiceError when AI response fails schema check', async () => {
    const httpClient = {
      post: async () => {
        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: '',
                    ingredients: [],
                  }),
                },
              },
            ],
          },
        };
      },
    };

    const client = new MealSwapAiClient({ apiKey: 'test-key', httpClient });
    await expect(client.generate({ system: 'sys', user: 'usr' })).rejects.toThrow(
      'AI response does not match the expected meal schema'
    );
  });
});
