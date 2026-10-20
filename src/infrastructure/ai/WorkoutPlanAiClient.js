import axios from 'axios';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { getAiConfig } from './aiConfig.js';
import { extractAndParseJSON } from './extractJson.js';

export class WorkoutPlanAiClient {
  constructor({
    apiKey,
    baseURL,
    model,
    httpClient,
    workoutMaxTokens,
    temperature,
    networkMaxAttempts = 3,
    retryDelayMs = 1000,
    sleep,
  } = {}) {
    const config = getAiConfig();
    this.apiKey = apiKey ?? config.apiKey;
    this.baseURL = baseURL ?? config.baseURL;
    this.model = model ?? config.model;
    this.httpClient = httpClient ?? axios.create({ baseURL: this.baseURL });
    this.workoutMaxTokens = workoutMaxTokens ?? config.workoutMaxTokens ?? 12000;
    this.temperature = temperature ?? config.workoutTemperature ?? 0.3;
    this.networkMaxAttempts = networkMaxAttempts;
    this.retryDelayMs = retryDelayMs;
    this.sleep = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async generate({ system, user, maxRetries = 1 }) {
    if (!this.apiKey) {
      throw new ExternalServiceError('AI API key is not configured');
    }

    if (process.env.NODE_ENV === 'development') {
      console.log('\n================ AI PROMPT LOG (DEV) ================');
      console.log('--- SYSTEM PROMPT ---');
      console.log(system);
      console.log('\n--- USER PROMPT ---');
      console.log(user);
      console.log('=====================================================\n');
    }

    let lastError;
    let networkFailures = 0;
    let contentFailures = 0;

    for (;;) {
      try {
        const response = await this.httpClient.post(
          '/chat/completions',
          {
            model: this.model,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            response_format: { type: 'json_object' },
            temperature: this.temperature,
            max_tokens: this.workoutMaxTokens,
            stream: false,
          },
          {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
          }
        );

        const choice = response?.data?.choices?.[0];
        if (choice?.finish_reason === 'length') {
          throw new ExternalServiceError('AI workout plan generation was truncated due to token limit');
        }

        const content = choice?.message?.content ?? '';
        let plan;

        try {
          plan = extractAndParseJSON(content);
        } catch {
          throw new ExternalServiceError('AI returned invalid JSON for workout plan');
        }

        return plan;
      } catch (error) {
        lastError = error;

        if (this._isTransientNetworkError(error)) {
          networkFailures++;
          if (networkFailures < this.networkMaxAttempts) {
            console.warn(
              `[WorkoutPlanAiClient] Network attempt ${networkFailures} failed (${error.code ?? error.message}). Retrying...`
            );
            await this.sleep(this.retryDelayMs * networkFailures);
            continue;
          }
        } else if (error instanceof ExternalServiceError) {
          const isRetryable =
            error.message.includes('truncated') || error.message.includes('invalid JSON');

          contentFailures++;
          if (contentFailures <= maxRetries && isRetryable) {
            console.warn(
              `[WorkoutPlanAiClient] Attempt ${contentFailures} failed (${error.message}). Retrying...`
            );
            continue;
          }

          throw error;
        }

        if (error instanceof ExternalServiceError) {
          throw error;
        }

        const providerMessage = error?.response?.data?.error?.message ?? error?.response?.data?.message;
        console.error('[WorkoutPlanAiClient] AI request failed', {
          status: error?.response?.status ?? null,
          code: error?.code ?? null,
          model: this.model,
          providerMessage:
            typeof providerMessage === 'string'
              ? providerMessage.replace(/[\r\n\t]/g, ' ').slice(0, 300)
              : null,
        });

        throw new ExternalServiceError('Failed to reach AI API for workout plan');
      }
    }
  }

  _isTransientNetworkError(error) {
    if (error instanceof ExternalServiceError) return false;
    const status = error?.response?.status;
    if (status) return status === 408 || status === 429 || status >= 500;
    const transientCodes = new Set([
      'ECONNRESET',
      'ETIMEDOUT',
      'ECONNABORTED',
      'ECONNREFUSED',
      'EAI_AGAIN',
      'ENOTFOUND',
      'EPIPE',
      'ERR_NETWORK',
    ]);
    return transientCodes.has(error?.code) || /socket disconnected|TLS|network/i.test(error?.message ?? '');
  }
}
