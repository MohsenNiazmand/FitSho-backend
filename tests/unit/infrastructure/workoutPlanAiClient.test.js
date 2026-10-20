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

  it('uses configurable workoutMaxTokens and passes it in chat completions request', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: {
          choices: [
            {
              finish_reason: 'stop',
              message: { content: JSON.stringify({ sessions: [] }) },
            },
          ],
        },
      }),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      workoutMaxTokens: 14000,
      httpClient,
    });

    const result = await client.generate({ system: 'sys', user: 'usr' });
    expect(result).toEqual({ sessions: [] });
    expect(httpClient.post).toHaveBeenCalledWith(
      '/chat/completions',
      expect.objectContaining({ max_tokens: 14000 }),
      expect.any(Object)
    );
  });

  it('retries once when finish_reason is length and succeeds on second attempt', async () => {
    const httpClient = {
      post: jest
        .fn()
        .mockResolvedValueOnce({
          data: {
            choices: [
              {
                finish_reason: 'length',
                message: { content: '{"sessions": [' },
              },
            ],
          },
        })
        .mockResolvedValueOnce({
          data: {
            choices: [
              {
                finish_reason: 'stop',
                message: { content: JSON.stringify({ sessions: [{ sessionId: 'session_1' }] }) },
              },
            ],
          },
        }),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
    });

    const result = await client.generate({ system: 'sys', user: 'usr' });
    expect(result).toEqual({ sessions: [{ sessionId: 'session_1' }] });
    expect(httpClient.post).toHaveBeenCalledTimes(2);
  });

  it('throws ExternalServiceError when both attempts fail due to truncated response (finish_reason: length)', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: {
          choices: [
            {
              finish_reason: 'length',
              message: { content: '{"sessions": [' },
            },
          ],
        },
      }),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
    });

    await expect(client.generate({ system: 'sys', user: 'usr' })).rejects.toThrow(
      /AI workout plan generation was truncated due to token limit/
    );
    expect(httpClient.post).toHaveBeenCalledTimes(2);
  });

  it('retries once on invalid JSON and throws ExternalServiceError when second attempt also fails', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: {
          choices: [
            {
              finish_reason: 'stop',
              message: { content: 'not valid json at all {{<' },
            },
          ],
        },
      }),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
    });

    await expect(client.generate({ system: 'sys', user: 'usr' })).rejects.toThrow(
      /AI returned invalid JSON for workout plan/
    );
    expect(httpClient.post).toHaveBeenCalledTimes(2);
  });

  it('passes configured temperature to chat completions request', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: {
          choices: [
            {
              finish_reason: 'stop',
              message: { content: JSON.stringify({ sessions: [] }) },
            },
          ],
        },
      }),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      temperature: 0.4,
      httpClient,
    });

    await client.generate({ system: 'sys', user: 'usr' });
    expect(httpClient.post).toHaveBeenCalledWith(
      '/chat/completions',
      expect.objectContaining({ temperature: 0.4 }),
      expect.any(Object)
    );
  });

  it('retries transient 500 error up to networkMaxAttempts with sleep backoff and succeeds', async () => {
    const sleepMock = jest.fn().mockResolvedValue();
    const serverError = Object.assign(new Error('Server Error'), {
      response: { status: 500, data: { message: 'Internal error' } },
    });

    const httpClient = {
      post: jest
        .fn()
        .mockRejectedValueOnce(serverError)
        .mockResolvedValueOnce({
          data: {
            choices: [
              {
                finish_reason: 'stop',
                message: { content: JSON.stringify({ sessions: [] }) },
              },
            ],
          },
        }),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
      sleep: sleepMock,
      retryDelayMs: 50,
      networkMaxAttempts: 3,
    });

    const result = await client.generate({ system: 'sys', user: 'usr' });
    expect(result).toEqual({ sessions: [] });
    expect(httpClient.post).toHaveBeenCalledTimes(2);
    expect(sleepMock).toHaveBeenCalledWith(50);
  });

  it('does not retry 400 Bad Request error and throws ExternalServiceError immediately', async () => {
    const sleepMock = jest.fn().mockResolvedValue();
    const badRequestError = Object.assign(new Error('Bad Request'), {
      response: { status: 400, data: { error: { message: 'Bad prompt' } } },
    });

    const httpClient = {
      post: jest.fn().mockRejectedValue(badRequestError),
    };

    const client = new WorkoutPlanAiClient({
      apiKey: 'test-key',
      baseURL: 'https://api.test',
      model: 'test-model',
      httpClient,
      sleep: sleepMock,
      networkMaxAttempts: 3,
    });

    await expect(client.generate({ system: 'sys', user: 'usr' })).rejects.toThrow(
      ExternalServiceError
    );
    expect(httpClient.post).toHaveBeenCalledTimes(1);
    expect(sleepMock).not.toHaveBeenCalled();
  });
});