export const DIETARY_PREFERENCES = [
  { id: 'vegan', label: 'وگان', freeTier: true },
  { id: 'vegetarian', label: 'گیاهخوار', freeTier: true },
  { id: 'halal', label: 'حلال', freeTier: true },
  { id: 'gluten_free', label: 'بدون گلوتن', freeTier: true },
  { id: 'low_carb', label: 'کم‌کربوهیدرات', freeTier: false },
  { id: 'high_protein', label: 'پروتئین بالا', freeTier: false },
  { id: 'dairy_free', label: 'بدون لبنیات', freeTier: true },
  { id: 'keto', label: 'کتو', freeTier: false },
];

export const GENDERS = [
  { id: 'male', label: 'مرد' },
  { id: 'female', label: 'زن' },
];

export const GOALS = [
  { id: 'weight_loss', label: 'کاهش وزن' },
  { id: 'weight_gain', label: 'افزایش وزن' },
  { id: 'muscle_gain', label: 'عضله‌سازی' },
  { id: 'maintenance', label: 'حفظ وزن' },
  { id: 'fitness', label: 'تناسب اندام' },
];

export const ACTIVITY_LEVELS = [
  { id: 'sedentary', label: 'کم‌تحرک' },
  { id: 'light', label: 'فعالیت سبک' },
  { id: 'moderate', label: 'فعالیت متوسط' },
  { id: 'active', label: 'فعال' },
  { id: 'very_active', label: 'بسیار فعال' },
];

export const MEAL_SLOT_KEYS = [
  'breakfast',
  'morning_snack',
  'lunch',
  'afternoon_snack',
  'dinner',
];

export const DEFAULT_MEAL_SLOTS = {
  breakfast: { enabled: true, time: '08:00' },
  morning_snack: { enabled: false, time: '11:00' },
  lunch: { enabled: true, time: '13:00' },
  afternoon_snack: { enabled: false, time: '16:00' },
  dinner: { enabled: true, time: '20:00' },
};

export const DIET_TEXT_MAX_LENGTH = 500;

export const AGE_MIN = 10;
export const AGE_MAX = 120;
export const HEIGHT_CM_MIN = 100;
export const HEIGHT_CM_MAX = 250;
export const WEIGHT_KG_MIN = 30;
export const WEIGHT_KG_MAX = 300;
