import axios from 'axios';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { getAiConfig } from './aiConfig.js';
import { extractAndParseJSON } from './extractJson.js';

export class WorkoutPlanAiClient {
  constructor({ apiKey, baseURL, model, httpClient, workoutMaxTokens } = {}) {
    const config = getAiConfig();
    this.apiKey = apiKey ?? config.apiKey;
    this.baseURL = baseURL ?? config.baseURL;
    this.model = model ?? config.model;
    this.httpClient = httpClient ?? axios.create({ baseURL: this.baseURL });
    this.workoutMaxTokens = workoutMaxTokens ?? config.workoutMaxTokens ?? 12000;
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

    const totalAttempts = 1 + Math.max(0, maxRetries);
    let lastError;

    for (let attempt = 1; attempt <= totalAttempts; attempt++) {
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
            temperature: 0.2,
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

        if (error instanceof ExternalServiceError) {
          const isRetryable =
            error.message.includes('truncated') || error.message.includes('invalid JSON');

          if (attempt < totalAttempts && isRetryable) {
            console.warn(
              `[WorkoutPlanAiClient] Attempt ${attempt} failed (${error.message}). Retrying...`
            );
            continue;
          }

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

    throw lastError;
  }
}
