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

  describe('Phase W2 - Overhaul Requirements Acceptance Tests', () => {
    test('blueprint appears with candidates and flat catalog is replaced by shortlists + fallback groups', () => {
      const { userPrompt } = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: baseWorkoutProfile,
        allowedExercises: mockAllowed,
      });

      expect(userPrompt).toContain('اسکلت ساختاری و کاندیدهای تمرین');
      expect(userPrompt).toContain('کاندیدهای مجاز:');
      expect(userPrompt).toContain('فهرست فشرده شناسه‌های کمکی و جایگزین بر اساس نقش عضلانی:');
      expect(userPrompt).toContain('[سینه]:');
    });

    test('time formula and 70% floor are present in system prompt', () => {
      const { systemPrompt } = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: baseWorkoutProfile,
        allowedExercises: mockAllowed,
      });

      expect(systemPrompt).toContain('تکرارها × ۳.۵ ثانیه + ۸ ثانیه');
      expect(systemPrompt).toContain('حدود ۶۰ ثانیه زمان جابجایی بین حرکات اصلی');
      expect(systemPrompt).toContain('حداقل ۷۰٪');
      expect(systemPrompt).toContain('حداکثر ۱۰۰٪');
    });

    test('style rules appear only for selected styles', () => {
      const yogaProfile = {
        ...baseWorkoutProfile,
        disciplines: ['flexibility'],
        styles: { flexibility: 'yoga_basic' },
      };

      const yogaPrompt = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: yogaProfile,
        allowedExercises: mockAllowed,
      });

      expect(yogaPrompt.systemPrompt).toContain('قوانین اجرای یوگا و کشش');
      expect(yogaPrompt.systemPrompt).toContain('مدت مکث هر وضعیت (hold): ۴۵ تا ۹۰ ثانیه');
      expect(yogaPrompt.systemPrompt).not.toContain('قوانین اجرای HIIT');

      const hiitProfile = {
        ...baseWorkoutProfile,
        disciplines: ['fitness'],
        styles: { fitness: 'hiit' },
      };

      const hiitPrompt = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: hiitProfile,
        allowedExercises: mockAllowed,
      });

      expect(hiitPrompt.systemPrompt).toContain('قوانین اجرای HIIT و اینتروال');
      expect(hiitPrompt.systemPrompt).toContain('۳۰:۳۰ یا ۴۰:۲۰ ثانیه');
      expect(hiitPrompt.systemPrompt).not.toContain('قوانین اجرای یوگا');
    });

    test('caution text appears only when cautionMode is true', () => {
      const cautionAllowed = [...mockAllowed];
      cautionAllowed.cautionMode = true;

      const cautionPrompt = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: baseWorkoutProfile,
        allowedExercises: cautionAllowed,
      });

      expect(cautionPrompt.systemPrompt).toContain('توجه ایمنی ویژه (حالت احتیاط مفاصل پایین‌تنه فعال است)');
      expect(cautionPrompt.systemPrompt).toContain('حرکات پربرخورد (پلایومتریک، پرش‌ها، کوهنورد و سایه‌زنی)');

      const regularPrompt = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: baseWorkoutProfile,
        allowedExercises: mockAllowed,
      });

      expect(regularPrompt.systemPrompt).not.toContain('حالت احتیاط مفاصل پایین‌تنه فعال است');
    });

    test('prompt size with grouped shortlists for a 5-day profile is compact', () => {
      // Simulate 100 exercises in allowed pool
      const fullAllowed = Array.from({ length: 100 }, (_, i) => ({
        id: `ex_${i}`,
        name: `حرکت ${i}`,
        category: i % 2 === 0 ? 'strength' : 'cardio',
        pattern: 'push',
        primaryMuscle: 'chest',
      }));

      // Old flat representation would have been 100 lines of `ex_i | حرکت i | strength | push | chest`
      const oldFlatCatalog = fullAllowed
        .map((ex) => `${ex.id} | ${ex.name} | ${ex.category} | ${ex.pattern} | ${ex.primaryMuscle}`)
        .join('\n');

      const fiveDayProfile = {
        ...baseWorkoutProfile,
        daysPerWeek: 5,
      };

      const { userPrompt } = builder.build({
        dietProfile: mockDietProfile,
        workoutProfile: fiveDayProfile,
        allowedExercises: fullAllowed,
      });

      // The new fallback section only contains grouped IDs, much shorter than the full catalog dump
      const fallbackSection = userPrompt.split('فهرست فشرده شناسه‌های کمکی')[1]?.split('ساختار JSON')[0] || '';
      expect(fallbackSection.length).toBeLessThan(oldFlatCatalog.length);
    });
  });
});

