import axios from 'axios';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { getAiConfig } from './aiConfig.js';
import { extractAndParseJSON } from './extractJson.js';
import { recomputeMealCalories } from '../../application/dietPlan/dietPlanNormalizer.js';

export class MealSwapAiClient {
  constructor({ apiKey, baseURL, model, httpClient } = {}) {
    const config = getAiConfig();
    this.apiKey = apiKey ?? config.apiKey;
    this.baseURL = baseURL ?? config.baseURL;
    this.model = model ?? config.model;
    this.temperature = config.temperature;
    this.httpClient = httpClient ?? axios.create({ baseURL: this.baseURL });
  }

  async generate({ system, user }) {
    if (!this.apiKey) throw new ExternalServiceError('AI API key is not configured');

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
          temperature: 0.1, // Lower temperature for more consistent JSON
          max_tokens: 2500,
          stream: false,
        },
        { headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' } }
      );

      const content = response?.data?.choices?.[0]?.message?.content ?? '';
      console.log('--- MEAL SWAP AI RAW CONTENT ---');
      console.log(content);
      console.log('--------------------------------');
      let meal;
      try {
        meal = extractAndParseJSON(content);
      } catch {
        throw new ExternalServiceError('AI returned invalid JSON for meal swap');
      }

      meal = this._normalizeMeal(meal);

      if (!this._isValidMeal(meal)) {
        throw new ExternalServiceError('AI response does not match the expected meal schema');
      }

      return meal;
    } catch (error) {
      if (error instanceof ExternalServiceError) throw error;
      throw new ExternalServiceError('Failed to reach AI API for meal swap');
    }
  }

  _normalizeMeal(meal) {
    if (!meal || typeof meal !== 'object') return meal;

    // Coerce top-level macros
    ['calories', 'proteinG', 'carbsG', 'fatG'].forEach((key) => {
      if (meal[key] !== undefined) {
        meal[key] = this._toNumber(meal[key]);
      }
    });

    // Coerce ingredient amounts
    if (Array.isArray(meal.ingredients)) {
      meal.ingredients.forEach((ing) => {
        if (ing && ing.amount !== undefined) {
          ing.amount = this._toNumber(ing.amount);
        }
      });
    }

    return recomputeMealCalories(meal);
  }

  _toNumber(value) {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string') return value;

    const normalized = value
      .trim()
      .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[^\d.-]/g, '');
    const parsed = Number(normalized);

    return Number.isNaN(parsed) ? value : parsed;
  }

  _isValidMeal(meal) {
    if (!meal || typeof meal !== 'object') return false;
    const hasTitle = typeof meal.title === 'string' && meal.title.trim().length > 0;
    const hasIngredients =
      Array.isArray(meal.ingredients) &&
      meal.ingredients.every(
        (i) =>
          typeof i.name === 'string' &&
          typeof i.amount === 'number' &&
          typeof i.unit === 'string'
      );
    const hasMacros = ['calories', 'proteinG', 'carbsG', 'fatG'].every(
      (k) => typeof meal[k] === 'number'
    );
    return hasTitle && hasIngredients && hasMacros;
  }
}
