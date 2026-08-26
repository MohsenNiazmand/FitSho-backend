import { MEAL_SLOT_KEYS } from '../../src/application/dietProfile/dietProfileOptionsConfig.js';
import { WEEK_DAYS } from '../../src/application/dietPlan/dietPlanConfig.js';

function makeMeal(title) {
  return {
    title,
    description: 'توضیح',
    ingredients: [{ name: 'برنج', amount: '۱ پیمانه' }],
    calories: 400,
    proteinG: 20,
    carbsG: 50,
    fatG: 10,
  };
}

function makeDay(day) {
  const meals = {};
  for (const slot of MEAL_SLOT_KEYS) {
    meals[slot] = makeMeal(`${day}-${slot}`);
  }

  return { day, meals };
}

export const validWeeklyPlan = {
  dailyCalorieTarget: 2000,
  days: WEEK_DAYS.map(makeDay),
};

export const validDietProfile = {
  id: 'profile-1',
  userId: 'user-1',
  age: 30,
  heightCm: 175,
  weightKg: 75,
  gender: 'male',
  job: 'مهندس',
  goal: 'weight_loss',
  goalNotes: null,
  activityLevel: 'moderate',
  doesExercise: false,
  exerciseType: null,
  exerciseDaysPerWeek: null,
  dietaryPreferences: ['halal'],
  allergiesNotes: null,
  mealSlots: {
    breakfast: { enabled: true, time: '08:00' },
    morning_snack: { enabled: false, time: '11:00' },
    lunch: { enabled: true, time: '13:00' },
    afternoon_snack: { enabled: false, time: '16:00' },
    dinner: { enabled: true, time: '20:00' },
  },
};
