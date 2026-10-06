const DEFAULT_TEMPERATURE = 0.3;
const DEFAULT_WORKOUT_MAX_TOKENS = 12000;
const MAX_PROVIDER_TOKENS = 16384;
const MIN_WORKOUT_MAX_TOKENS = 1000;

function parseTemperature(value) {
  if (value === undefined || value === null || value === '') {
    return DEFAULT_TEMPERATURE;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : DEFAULT_TEMPERATURE;
}

function parseWorkoutMaxTokens(value) {
  if (value === undefined || value === null || value === '') {
    return DEFAULT_WORKOUT_MAX_TOKENS;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < MIN_WORKOUT_MAX_TOKENS) {
    return DEFAULT_WORKOUT_MAX_TOKENS;
  }

  return Math.min(Math.floor(parsed), MAX_PROVIDER_TOKENS);
}

export function getAiConfig() {
  return {
    provider: process.env.AI_PROVIDER ?? 'deepseek',
    baseURL: process.env.AI_BASE_URL ?? process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com',
    apiKey: process.env.AI_API_KEY ?? process.env.DEEPSEEK_API_KEY,
    model: process.env.AI_MODEL ?? 'deepseek-chat',
    temperature: parseTemperature(process.env.AI_TEMPERATURE),
    workoutTemperature: parseTemperature(process.env.AI_WORKOUT_TEMPERATURE ?? process.env.AI_TEMPERATURE),
    workoutMaxTokens: parseWorkoutMaxTokens(process.env.AI_WORKOUT_MAX_TOKENS),
  };
}
