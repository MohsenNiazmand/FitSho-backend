import { jest } from '@jest/globals';
import { WorkoutPlanAiClient } from '../../../src/infrastructure/ai/WorkoutPlanAiClient.js';
import { ExternalServiceError } from '../../../src/domain/errors/AppError.js';

describe('WorkoutPlanAiClient', () => {
  it('logs safe upstream diagnostics and keeps credentials and prompts private', async () => {
    const error = Object.assign(new Error('Request failed'), {
      code: 'ERR_BAD_REQUEST',
      response: {
        status: 401,
        data: { error: { message: 'Invalid API key' } },
      },
    });
    const httpClient = { post: jest.fn().mockRejectedValue(error) };
    const client = new WorkoutPlanAiClient({
      apiKey: 'private-test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
    });
    const logSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        client.generate({ system: 'private system prompt', user: 'private user prompt' })
      ).rejects.toThrow(ExternalServiceError);

      expect(logSpy).toHaveBeenCalledWith('[WorkoutPlanAiClient] AI request failed', {
        status: 401,
        code: 'ERR_BAD_REQUEST',
        model: 'test-model',
        providerMessage: 'Invalid API key',
      });
      const loggedDetails = JSON.stringify(logSpy.mock.calls);
      expect(loggedDetails).not.toContain('private-test-key');
      expect(loggedDetails).not.toContain('private system prompt');
      expect(loggedDetails).not.toContain('private user prompt');
    } finally {
      logSpy.mockRestore();
    }
  });
});