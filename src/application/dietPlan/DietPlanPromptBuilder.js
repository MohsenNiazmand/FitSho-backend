import { ValidationError } from '../../domain/errors/AppError.js';
import { computeBmi } from '../dietProfile/formatDietProfileForApi.js';
import { DietProfileOptionsService } from '../dietProfile/DietProfileOptionsService.js';
import { MEAL_SLOT_KEYS } from '../dietProfile/dietProfileOptionsConfig.js';
import { MEAL_SLOT_LABELS, WEEK_DAYS } from './dietPlanConfig.js';

const MEAL_SCHEMA =
  '{"title":"string — نام غذا به فارسی","description":"string — توضیح کوتاه","ingredients":[{"name":"string","amount":"string"}],"calories":0,"proteinG":0,"carbsG":0,"fatG":0}';

export class DietPlanPromptBuilder {
  constructor(dietProfileOptionsService = new DietProfileOptionsService()) {
    this.dietProfileOptionsService = dietProfileOptionsService;
  }

  build(profile) {
    if (!profile) {
      throw new ValidationError('Diet profile is required to generate a plan');
    }

    const bmi = computeBmi(profile.weightKg, profile.heightCm);
    const goalLabel = this.dietProfileOptionsService.getGoalById(profile.goal)?.label ?? profile.goal;
    const activityLabel =
      this.dietProfileOptionsService.getActivityLevelById(profile.activityLevel)?.label ??
      profile.activityLevel;
    const genderLabel =
      this.dietProfileOptionsService.getGenderById(profile.gender)?.label ?? profile.gender;

    const dietaryLabels = (profile.dietaryPreferences ?? []).map(
      (id) => this.dietProfileOptionsService.getDietaryPreferenceById(id)?.label ?? id
    );

    const enabledSlots = this._getEnabledSlots(profile.mealSlots);

    const systemPrompt = [
      'شما یک متخصص تغذیه و برنامه‌ریز غذایی فارسی‌زبان هستید.',
      'باید فقط یک JSON معتبر پاسخ دهید؛ بدون Markdown، بدون کدفنس و بدون متن اضافه.',
      `اسکیما: {"dailyCalorieTarget":0,"days":[{"day":"saturday|sunday|monday|tuesday|wednesday|thursday|friday","meals":{"breakfast":${MEAL_SCHEMA},"morning_snack":${MEAL_SCHEMA},"lunch":${MEAL_SCHEMA},"afternoon_snack":${MEAL_SCHEMA},"dinner":${MEAL_SCHEMA}}}]}`.replace(
        /\s+/g,
        ' '
      ),
      'برای هر روز هفته دقیقاً ۷ روز با کلید day انگلیسی (saturday تا friday) برگردان.',
      'در meals فقط وعده‌های فعال کاربر را پر کن؛ برای وعده غیرفعال مقدار null بگذار.',
      'مواد و توضیحات به فارسی؛ مقادیر amount با ارقام فارسی؛ calories و proteinG و carbsG و fatG عدد JSON.',
      'برنامه باید با هدف، BMI، سطح فعالیت، رژیم غذایی و حساسیت‌های کاربر سازگار باشد.',
      'غذاهای ایرانی و متنوع پیشنهاد بده؛ از تکرار یکسان در همه روزها پرهیز کن.',
      'این برنامه جای مشاوره پزشک یا متخصص تغذیه را نمی‌گیرد.',
    ].join(' ');

    const userParts = [
      'یک برنامه غذایی هفتگی شخصی‌سازی‌شده بساز.',
      profile.dailyCalorieTarget ? `هدف کالری روزانه: ${profile.dailyCalorieTarget} کیلوکالری` : null,
      `سن: ${profile.age} سال`,
      `قد: ${profile.heightCm} سانتی‌متر`,
      `وزن: ${profile.weightKg} کیلوگرم`,
      bmi !== null ? `BMI: ${bmi}` : null,
      `جنسیت: ${genderLabel}`,
      profile.job ? `شغل: ${profile.job}` : null,
      `هدف: ${goalLabel}`,
      profile.goalNotes ? `توضیح هدف: ${profile.goalNotes}` : null,
      `سطح فعالیت: ${activityLabel}`,
      profile.doesExercise
        ? `ورزش: ${profile.exerciseType}، ${profile.exerciseDaysPerWeek} روز در هفته`
        : 'ورزش: ندارد',
      dietaryLabels.length > 0 ? `ترجیحات غذایی: ${dietaryLabels.join('، ')}` : null,
      profile.allergiesNotes ? `حساسیت‌ها/محدودیت‌ها: ${profile.allergiesNotes}` : null,
      `وعده‌های فعال: ${enabledSlots.map((key) => MEAL_SLOT_LABELS[key]).join('، ')}`,
    ].filter(Boolean);

    return {
      system: systemPrompt,
      user: userParts.join(' '),
    };
  }

  _getEnabledSlots(mealSlots) {
    if (!mealSlots || typeof mealSlots !== 'object') {
      return MEAL_SLOT_KEYS;
    }

    return MEAL_SLOT_KEYS.filter((key) => mealSlots[key]?.enabled !== false);
  }
}

export { WEEK_DAYS };
