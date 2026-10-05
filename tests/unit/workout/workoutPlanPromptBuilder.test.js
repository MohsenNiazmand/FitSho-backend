import { WorkoutPlanPromptBuilder } from '../../../src/application/workout/WorkoutPlanPromptBuilder.js';

describe('WorkoutPlanPromptBuilder Unit Tests', () => {
  let builder;

  const mockDietProfile = {
    age: 28,
    gender: 'male',
    heightCm: 175,
    weightKg: 75,
    bmi: 24.5,
  };

  const baseWorkoutProfile = {
    disciplines: ['bodybuilding'],
    styles: { bodybuilding: 'full_body' },
    primaryGoal: 'muscle_gain',
    level: 'beginner',
    daysPerWeek: 3,
    sessionMinutes: 60,
    location: 'gym',
    equipment: ['dumbbell', 'bench'],
    injuryAreas: ['low_back_disc'],
    medicalConditions: [],
    painLevel: 3,
    injuryNotes: 'درد خفیف فصلی در فیله کمر',
  };

  const mockAllowed = [
    {
      id: 'db_bench',
      name: 'پرس سینه دمبل',
      category: 'strength',
      pattern: 'horizontal_push',
      primaryMuscle: 'chest',
    },
    {
      id: 'push_up',
      name: 'شنا سوئدی',
      category: 'strength',
      pattern: 'horizontal_push',
      primaryMuscle: 'chest',
    },
  ];

  beforeEach(() => {
    builder = new WorkoutPlanPromptBuilder();
  });

  test('should build system and user prompts with passive injury notes inside triple quotes', () => {
    const { systemPrompt, userPrompt } = builder.build({
      dietProfile: mockDietProfile,
      workoutProfile: baseWorkoutProfile,
      allowedExercises: mockAllowed,
    });

    expect(systemPrompt).toContain('مربی ارشد بدنسازی');
    expect(userPrompt).toContain('سن 28 سال');
    expect(userPrompt).toContain('db_bench');
    expect(userPrompt).toContain('"""\nدرد خفیف فصلی در فیله کمر\n"""');
  });

  test('prompt includes the three-level table and contains no mention of حرفه‌ای', () => {
    const { systemPrompt } = builder.build({
      dietProfile: mockDietProfile,
      workoutProfile: baseWorkoutProfile,
      allowedExercises: mockAllowed,
    });

    expect(systemPrompt).toContain('مبتدی (beginner): ۸ تا ۱۲ ست');
    expect(systemPrompt).toContain('متوسط (intermediate): ۱۲ تا ۱۶ ست');
    expect(systemPrompt).toContain('پیشرفته (advanced): ۱۴ تا ۲۰ ست');
    expect(systemPrompt).not.toContain('حرفه‌ای');
  });

  test.each([3, 4, 5, 6])(
    'for bro_split with %i days the matching template appears and other styles templates do not',
    (days) => {
      const workoutProfile = {
        ...baseWorkoutProfile,
        styles: { bodybuilding: 'bro_split' },
        daysPerWeek: days,
      };

      const { systemPrompt } = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile,
        allowedExercises: mockAllowed,
      });

      expect(systemPrompt).toContain(`سبک تفکیکی تک‌عضله‌ای (Bro Split) - ${days} روزه`);
      // Other styles' templates must NOT appear
      expect(systemPrompt).not.toContain('Push / Pull / Legs');
      expect(systemPrompt).not.toContain('Upper / Lower');
      expect(systemPrompt).not.toContain('PHUL');
      expect(systemPrompt).not.toContain('Strength 5x5');
    }
  );

  test('two-discipline prompt contains both style labels and the combination rule', () => {
    const twoDisciplineProfile = {
      ...baseWorkoutProfile,
      disciplines: ['bodybuilding', 'fitness'],
      styles: {
        bodybuilding: 'push_pull_legs',
        fitness: 'circuit',
      },
      daysPerWeek: 4,
    };

    const { systemPrompt, userPrompt } = builder.build({
      dietProfile: mockDietProfile,
      workoutProfile: twoDisciplineProfile,
      allowedExercises: mockAllowed,
    });

    // System prompt includes combination rule
    expect(systemPrompt).toContain('قوانین ترکیب دو رشته ورزشی');
    expect(systemPrompt).toContain('بدنسازی');
    expect(systemPrompt).toContain('فیتنس و تناسب اندام');
    expect(systemPrompt).toContain('پوش، پول، لگ');
    expect(systemPrompt).toContain('تمرین دایره‌ای');

    // User prompt contains both disciplines and styles
    expect(userPrompt).toContain('بدنسازی');
    expect(userPrompt).toContain('فیتنس و تناسب اندام');
    expect(userPrompt).toContain('پوش، پول، لگ');
    expect(userPrompt).toContain('تمرین دایره‌ای');
  });

  test('time-budget table is present and interpolates daysPerWeek and sessionMinutes', () => {
    const customMinutesProfile = {
      ...baseWorkoutProfile,
      daysPerWeek: 5,
      sessionMinutes: 45,
    };

    const { systemPrompt } = builder.build({
      dietProfile: mockDietProfile,
      workoutProfile: customMinutesProfile,
      allowedExercises: mockAllowed,
    });

    expect(systemPrompt).toContain('بودجه زمانی جلسات (45 دقیقه در هر جلسه، 5 جلسه در هفته)');
    expect(systemPrompt).toContain('تا ۳۰ دقیقه: ۳ تا ۴ حرکت اصلی');
    expect(systemPrompt).toContain('۳۱ تا ۴۵ دقیقه: ۴ تا ۵ حرکت اصلی');
    expect(systemPrompt).toContain('۴۶ تا ۷۵ دقیقه: ۵ تا ۶ حرکت اصلی');
    expect(systemPrompt).toContain('بیشتر از ۷۵ دقیقه: ۶ تا ۸ حرکت اصلی');
    expect(systemPrompt).toContain('durationMin');
  });

  test('primary goal dictates main rep ranges and secondary goal is strictly accessory', () => {
    const profileWithGoals = {
      ...baseWorkoutProfile,
      primaryGoal: 'muscle_gain',
      secondaryGoal: 'fat_loss',
    };

    const { systemPrompt, userPrompt } = builder.build({
      dietProfile: mockDietProfile,
      workoutProfile: profileWithGoals,
      allowedExercises: mockAllowed,
    });

    expect(systemPrompt).toContain('اولویت و تنظیم اهداف تمرینی');
    expect(systemPrompt).toContain('هدف اصلی کاربر مبنای اصلی تعیین دامنه تکرارها');
    expect(systemPrompt).toContain('هدف ثانویه (در صورت وجود) صرفاً روی انتخاب حرکات کمکی');
    expect(userPrompt).toContain('هدف اصلی:');
    expect(userPrompt).toContain('هدف ثانویه:');
  });
});
