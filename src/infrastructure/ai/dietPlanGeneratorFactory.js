import { getAiConfig } from './aiConfig.js';
import { DietPlanAiClient } from './DietPlanAiClient.js';

export function createDietPlanGenerator() {
  const config = getAiConfig();
  return new DietPlanAiClient({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    model: config.model,
  });
}
