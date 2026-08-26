export function formatDietProfileForApi(profile) {
  if (!profile) {
    return profile;
  }

  return {
    id: profile.id,
    age: profile.age,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    gender: profile.gender,
    job: profile.job,
    goal: profile.goal,
    goalNotes: profile.goalNotes,
    activityLevel: profile.activityLevel,
    doesExercise: profile.doesExercise,
    exerciseType: profile.exerciseType,
    exerciseDaysPerWeek: profile.exerciseDaysPerWeek,
    dietaryPreferences: profile.dietaryPreferences,
    allergiesNotes: profile.allergiesNotes,
    mealSlots: profile.mealSlots ?? {},
    bmi: profile.bmi,
    dailyCalorieTarget: profile.dailyCalorieTarget,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

export function computeBmi(weightKg, heightCm) {
  if (!weightKg || !heightCm) {
    return null;
  }

  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return Math.round(bmi * 10) / 10;
}
