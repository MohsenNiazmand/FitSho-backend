import { computeBmi } from '../dietProfile/formatDietProfileForApi.js';

export const SAFETY_CALORIE_FLOOR = {
  male: 1500,
  female: 1200,
};

export function getSafetyFloor(gender) {
  return gender === 'male' ? SAFETY_CALORIE_FLOOR.male : SAFETY_CALORIE_FLOOR.female;
}

export const PROTEIN_G_PER_KG = {
  weight_loss: [1.6, 2.0],
  muscle_gain: [1.8, 2.2],
  weight_gain: [1.4, 1.8],
  fitness_active: [1.6, 2.0],
  fitness_inactive: [1.2, 1.6],
  maintenance_active: [1.4, 1.8],
  maintenance_inactive: [1.2, 1.5],
};

export const MAX_PROTEIN_CALORIE_SHARE = 0.35;
export const MIN_FAT_CALORIE_SHARE = 0.2;
export const MAX_FAT_CALORIE_SHARE = 0.35;

export function calculateProteinRange(profile, bmi, dailyCalories) {
  if (!profile) return null;
  const weightKg = Number(profile.weightKg);
  if (!weightKg || weightKg <= 0) return null;

  const currentBmi = bmi ?? computeBmi(profile.weightKg, profile.heightCm);

  // For BMI >= 30 use an adjusted body weight so the target is not inflated by fat mass.
  let referenceWeight = weightKg;
  const heightM = Number(profile.heightCm) / 100;
  if (currentBmi && currentBmi >= 30 && heightM > 0) {
    const idealWeight = 25 * heightM * heightM;
    referenceWeight = idealWeight + 0.25 * (weightKg - idealWeight);
  }

  let key;
  switch (profile.goal) {
    case 'weight_loss':
    case 'muscle_gain':
    case 'weight_gain':
      key = profile.goal;
      break;
    case 'fitness':
      key = profile.doesExercise ? 'fitness_active' : 'fitness_inactive';
      break;
    default:
      key = profile.doesExercise ? 'maintenance_active' : 'maintenance_inactive';
  }

  const [minPerKg, maxPerKg] = PROTEIN_G_PER_KG[key] ?? [1.4, 1.8];
  let minG = Math.round(referenceWeight * minPerKg);
  let maxG = Math.round(referenceWeight * maxPerKg);

  const calories = dailyCalories ?? profile.dailyCalorieTarget;
  if (calories) {
    const proteinCap = Math.floor((calories * MAX_PROTEIN_CALORIE_SHARE) / 4);
    maxG = Math.min(maxG, proteinCap);
    minG = Math.min(minG, maxG);
  }

  return { minG, maxG };
}
