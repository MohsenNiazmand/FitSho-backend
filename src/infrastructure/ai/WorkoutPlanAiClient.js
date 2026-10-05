import axios from 'axios';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { getAiConfig } from './aiConfig.js';
import { extractAndParseJSON } from './extractJson.js';

export class WorkoutPlanAiClient {
  constructor({ apiKey, baseURL, model, httpClient } = {}) {
    const config = getAiConfig();
    this.apiKey = apiKey ?? config.apiKey;
    this.baseURL = baseURL ?? config.baseURL;
    this.model = model ?? config.model;
    this.httpClient = httpClient ?? axios.create({ baseURL: this.baseURL });
  }

  async generate({ system, user }) {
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
          max_tokens: 8000,
          stream: false,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const content = response?.data?.choices?.[0]?.message?.content ?? '';
      let plan;

      try {
        plan = extractAndParseJSON(content);
      } catch {
        throw new ExternalServiceError('AI returned invalid JSON for workout plan');
      }

      return plan;
    } catch (error) {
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
