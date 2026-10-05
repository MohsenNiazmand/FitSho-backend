import { getAiConfig } from './aiConfig.js';
import { WorkoutPlanAiClient } from './WorkoutPlanAiClient.js';

export function createWorkoutPlanGenerator() {
  const config = getAiConfig();
  return new WorkoutPlanAiClient({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    model: config.model,
  });
}
