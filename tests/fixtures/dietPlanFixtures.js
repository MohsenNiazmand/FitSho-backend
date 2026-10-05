import { MEAL_SLOT_KEYS } from '../../src/application/dietProfile/dietProfileOptionsConfig.js';
import { WEEK_DAYS } from '../../src/application/dietPlan/dietPlanConfig.js';

const LUNCH_STAPLES = [
  [{ name: 'برنج پخته', amount: 150, unit: 'گرم' }, { name: 'خوراک مرغ پخته', amount: 100, unit: 'گرم' }],
  [{ name: 'پاستا پخته', amount: 150, unit: 'گرم' }],
  [{ name: 'عدسی پخته', amount: 200, unit: 'گرم' }],
  [{ name: 'برنج پخته', amount: 150, unit: 'گرم' }, { name: 'خورشت بامیه پخته', amount: 150, unit: 'گرم' }],
  [{ name: 'سیب‌زمینی پخته', amount: 200, unit: 'گرم' }, { name: 'تخم‌مرغ آب‌پز', amount: 2, unit: 'عدد' }],
  [{ name: 'فیله ماهی پخته', amount: 150, unit: 'گرم' }],
  [{ name: 'برنج پخته', amount: 150, unit: 'گرم' }, { name: 'خوراک لوبیا پخته', amount: 150, unit: 'گرم' }],
];

const DINNER_STAPLES = [
  [{ name: 'سیب‌زمینی پخته', amount: 200, unit: 'گرم' }],
  [{ name: 'خوراک لوبیاچیتی پخته', amount: 200, unit: 'گرم' }],
  [{ name: 'سوپ جو پخته', amount: 250, unit: 'گرم' }],
  [{ name: 'کوکو سبزی پخته', amount: 150, unit: 'گرم' }, { name: 'نان سنگک', amount: 60, unit: 'گرم' }],
  [{ name: 'کوفته تبریزی پخته', amount: 180, unit: 'گرم' }],
  [{ name: 'خوراک بوقلمون پخته', amount: 150, unit: 'گرم' }],
  [{ name: 'املت گوجه‌فرنگی پخته', amount: 150, unit: 'گرم' }, { name: 'نان تافتون', amount: 50, unit: 'گرم' }],
];

function getIngredientsForSlot(slot, dayIndex) {
  if (slot === 'breakfast') {
    return [{ name: 'پنیر کم‌چرب', amount: 40, unit: 'گرم' }, { name: 'گردو', amount: 20, unit: 'گرم' }];
  }
  if (slot === 'morning_snack') {
    return [{ name: 'سیب', amount: 1, unit: 'عدد' }];
  }
  if (slot === 'lunch') {
    return LUNCH_STAPLES[dayIndex % LUNCH_STAPLES.length];
  }
  if (slot === 'afternoon_snack') {
    return [{ name: 'بادام', amount: 20, unit: 'گرم' }];
  }
  if (slot === 'dinner') {
    return DINNER_STAPLES[dayIndex % DINNER_STAPLES.length];
  }
  return [{ name: 'ماست کم‌چرب', amount: 100, unit: 'گرم' }];
}

function makeMeal(title, slot, dayIndex) {
  const ingredients = getIngredientsForSlot(slot, dayIndex);
  return {
    title,
    description: 'توضیح',
    ingredients,
    calories: 400,
    proteinG: 26,
    carbsG: 48,
    fatG: 11,
  };
}

function makeDay(day, dayIndex) {
  const meals = {};
  for (const slot of MEAL_SLOT_KEYS) {
    meals[slot] = makeMeal(`${day}-${slot}`, slot, dayIndex);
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
  dailyCalorieTarget: 2000,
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
