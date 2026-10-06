import axios from 'axios';
import { IDietPlanGenerator } from '../../application/dietPlan/IDietPlanGenerator.js';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { MEAL_SLOT_KEYS } from '../../application/dietProfile/dietProfileOptionsConfig.js';
import { getAiConfig } from './aiConfig.js';
import { WEEK_DAYS } from '../../application/dietPlan/dietPlanConfig.js';
import { extractAndParseJSON } from './extractJson.js';

export class DietPlanAiClient extends IDietPlanGenerator {
  constructor({ apiKey, baseURL, model, httpClient, networkMaxAttempts = 3, retryDelayMs = 1000, sleep } = {}) {
    super();
    this.networkMaxAttempts = networkMaxAttempts;
    this.retryDelayMs = retryDelayMs;
    this.sleep = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    const config = getAiConfig();
    this.apiKey = apiKey ?? config.apiKey;
    this.baseURL = baseURL ?? config.baseURL;
    this.model = model ?? config.model;
    this.temperature = config.temperature;
    this.httpClient = httpClient ?? axios.create({ baseURL: this.baseURL });
  }

  async generate({ system, user }, maxRetries = 1) {
    if (!this.apiKey) {
      throw new ExternalServiceError('AI API key is not configured');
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
            temperature: 0.1, // Minimal creativity for strict JSON consistency
            max_tokens: 8000, // Sufficient overhead for a full 7-day Persian diet JSON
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
          throw new ExternalServiceError('AI returned invalid JSON for diet plan');
        }

        plan = this._normalizePlan(plan);

        if (!this._isValidPlan(plan)) {
          throw new ExternalServiceError('AI response does not match the expected diet plan schema');
        }

        return plan;
      } catch (error) {
        lastError = error;

        if (error.message === 'AI API key is not configured') {
          throw error;
        }

        // Transient network/provider failures (e.g. ECONNRESET during TLS): up to
        // `networkMaxAttempts` attempts in total with a growing delay.
        if (this._isTransientNetworkError(error)) {
          networkFailures++;
          if (networkFailures < this.networkMaxAttempts) {
            console.warn(
              `[DietPlanAiClient] Network attempt ${networkFailures} failed (${error.code ?? error.message}). Retrying...`
            );
            await this.sleep(this.retryDelayMs * networkFailures);
            continue;
          }
        } else if (error instanceof ExternalServiceError) {
          // Invalid JSON / schema from the model: a limited number of immediate retries.
          contentFailures++;
          if (contentFailures <= maxRetries) {
            console.warn(`[DietPlanAiClient] Attempt ${contentFailures} failed (${error.message}). Retrying...`);
            continue;
          }
        }

        if (error instanceof ExternalServiceError) {
          throw error;
        }

        const providerMessage = error?.response?.data?.error?.message ?? error?.response?.data?.message;
        console.error('[DietPlanAiClient] AI request failed', {
          status: error?.response?.status ?? null,
          code: error?.code ?? null,
          model: this.model,
          providerMessage:
            typeof providerMessage === 'string'
              ? providerMessage.replace(/[\r\n\t]/g, ' ').slice(0, 300)
              : null,
        });

        throw new ExternalServiceError('Failed to reach AI API for diet plan');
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

  _normalizePlan(plan) {
    if (!plan || typeof plan !== 'object') {
      return plan;
    }

    plan.dailyCalorieTarget = this._toNumber(plan.dailyCalorieTarget);

    if (Array.isArray(plan.days)) {
      plan.days = plan.days.map((dayEntry) => this._normalizeDay(dayEntry));
    }

    return plan;
  }

  _normalizeDay(dayEntry) {
    if (!dayEntry?.meals || typeof dayEntry.meals !== 'object') {
      return dayEntry;
    }

    for (const slot of MEAL_SLOT_KEYS) {
      const meal = dayEntry.meals[slot];
      if (meal && typeof meal === 'object') {
        // Coerce top-level macros
        for (const key of ['calories', 'proteinG', 'carbsG', 'fatG']) {
          if (meal[key] !== undefined) {
            meal[key] = this._toNumber(meal[key]);
          }
        }
        // Coerce ingredient amounts
        if (Array.isArray(meal.ingredients)) {
          meal.ingredients.forEach((ing) => {
            if (ing && ing.amount !== undefined) {
              ing.amount = this._toNumber(ing.amount);
            }
          });
        }
        // Phase D2: Recompute calories = round(4*proteinG + 4*carbsG + 9*fatG)
        const p = Number(meal.proteinG) || 0;
        const c = Number(meal.carbsG) || 0;
        const f = Number(meal.fatG) || 0;
        const derivedCalories = Math.round(4 * p + 4 * c + 9 * f);
        if (Number.isFinite(meal.calories) && meal.calories !== derivedCalories) {
          if (typeof console.debug === 'function') {
            console.debug(
              `[DietPlanAiClient] Meal "${meal.title}" calories adjusted: stated=${meal.calories}, derived=${derivedCalories}`
            );
          }
        }
        meal.calories = derivedCalories;
      }
    }

    return dayEntry;
  }

  _toNumber(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value !== 'string') {
      return value;
    }

    const normalized = value
      .trim()
      .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[^\d.-]/g, '');
    const parsed = Number(normalized);

    return Number.isFinite(parsed) ? parsed : value;
  }

  _isValidPlan(plan) {
    if (!plan || typeof plan !== 'object') {
      return false;
    }

    if (typeof plan.dailyCalorieTarget !== 'number' || plan.dailyCalorieTarget <= 0) {
      return false;
    }

    if (!Array.isArray(plan.days) || plan.days.length !== 7) {
      return false;
    }

    const daySet = new Set(plan.days.map((d) => d.day));
    if (!WEEK_DAYS.every((day) => daySet.has(day))) {
      return false;
    }

    return plan.days.every((dayEntry) => this._isValidDay(dayEntry));
  }

  _isValidDay(dayEntry) {
    if (!dayEntry || typeof dayEntry !== 'object') {
      return false;
    }

    if (!WEEK_DAYS.includes(dayEntry.day)) {
      return false;
    }

    if (!dayEntry.meals || typeof dayEntry.meals !== 'object') {
      return false;
    }

    return MEAL_SLOT_KEYS.every((slot) => {
      const meal = dayEntry.meals[slot];
      return meal === null || meal === undefined || this._isValidMeal(meal);
    });
  }

  _isValidMeal(meal) {
    if (!meal || typeof meal !== 'object') {
      return false;
    }

    const hasTitle = typeof meal.title === 'string' && meal.title.trim().length > 0;
    const hasDescription = typeof meal.description === 'string';
    const hasIngredients =
      Array.isArray(meal.ingredients) &&
      meal.ingredients.every(
        (item) =>
          item &&
          typeof item === 'object' &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0 &&
          typeof item.amount === 'number'
      );
    const hasMacros = ['calories', 'proteinG', 'carbsG', 'fatG'].every(
      (key) => typeof meal[key] === 'number'
    );

    return hasTitle && hasDescription && hasIngredients && hasMacros;
  }
}
