import { DietPlanPromptBuilder } from '../../../src/application/dietPlan/DietPlanPromptBuilder.js';

const allSlots = {
  breakfast: { enabled: true, time: '08:00' },
  morning_snack: { enabled: true, time: '10:30' },
  lunch: { enabled: true, time: '13:00' },
  afternoon_snack: { enabled: true, time: '16:30' },
  dinner: { enabled: true, time: '20:00' },
};

const makeProfile = (overrides = {}) => ({
  age: 31,
  heightCm: 174,
  weightKg: 88,
  gender: 'male',
  goal: 'fitness',
  activityLevel: 'moderate',
  doesExercise: true,
  exerciseType: 'بدنسازی',
  exerciseDaysPerWeek: 3,
  dietaryPreferences: [],
  mealSlots: allSlots,
  dailyCalorieTarget: 2000,
  ...overrides,
});

describe('DietPlanPromptBuilder nutrition rules', () => {
  const builder = new DietPlanPromptBuilder();

  it('lists per-slot calorie shares that sum exactly to the daily target', () => {
    const slots = builder._calculateSlotCalories(
      ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner'],
      2000
    );
    expect(Object.values(slots).reduce((a, b) => a + b, 0)).toBe(2000);
    expect(slots.lunch).toBeGreaterThan(slots.dinner - 1);
    expect(slots.dinner).toBeGreaterThan(slots.morning_snack);
  });

  it('re-normalizes shares when only some slots are enabled', () => {
    const slots = builder._calculateSlotCalories(['breakfast', 'lunch', 'dinner'], 1534);
    expect(Object.keys(slots)).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(Object.values(slots).reduce((a, b) => a + b, 0)).toBe(1534);
    expect(slots.dinner).toBeGreaterThan(1534 * 0.28);
  });

  it('puts the slot shares and protein target into the user prompt', () => {
    const { user } = builder.build(makeProfile({ dailyCalorieTarget: 2317 }));
    expect(user).toContain('سهم کالری هر وعده');
    expect(user).toContain('هدف پروتئین روزانه');
  });

  it('sets a fitness protein range of 1.6-2.0 g/kg for active users', () => {
    const range = builder._calculateProteinRange(makeProfile({ weightKg: 70, heightCm: 175 }), 22.9, 2500);
    expect(range).toEqual({ minG: 112, maxG: 140 });
  });

  it('uses adjusted weight for BMI >= 30 and caps protein at 35% of calories', () => {
    const profile = makeProfile({ goal: 'weight_loss', weightKg: 95, heightCm: 160, doesExercise: false });
    const range = builder._calculateProteinRange(profile, 37.1, 1534);
    expect(range.maxG).toBe(134);
    expect(range.minG).toBeLessThanOrEqual(range.maxG);
    expect(range.minG).toBeLessThan(95 * 1.6);
  });

  it('uses lower protein for inactive fitness/maintenance users', () => {
    const inactive = builder._calculateProteinRange(
      makeProfile({ doesExercise: false, weightKg: 70, heightCm: 175 }),
      22.9,
      2200
    );
    expect(inactive).toEqual({ minG: 84, maxG: 112 });
  });

  it('flags older, high-BMI or near-floor users for a cautious approach', () => {
    expect(builder._needsCautiousApproach(makeProfile({ age: 52 }), 25)).toBe(true);
    expect(builder._needsCautiousApproach(makeProfile(), 37)).toBe(true);
    expect(
      builder._needsCautiousApproach(makeProfile({ dailyCalorieTarget: 1534 }), 24)
    ).toBe(true);
    expect(builder._needsCautiousApproach(makeProfile(), 24)).toBe(false);

    const { user } = builder.build(makeProfile({ age: 52, dailyCalorieTarget: 1534 }));
    expect(user).toContain('هشدار ایمنی');
  });

  it('system prompt requires cooked weights, variety, and macro-derived calories', () => {
    const { system } = builder.build(makeProfile());
    expect(system).toContain('پخته');
    expect(system).toContain('حداکثر در ۳ روز');
    expect(system).toContain('۴×proteinG + ۴×carbsG + ۹×fatG');
    expect(system).toContain('۳٪');
  });

  it('keeps the JSON schema limited to the enabled slots', () => {
    const { system } = builder.build(
      makeProfile({
        mealSlots: {
          breakfast: { enabled: true },
          lunch: { enabled: true },
          dinner: { enabled: true },
          morning_snack: { enabled: false },
          afternoon_snack: { enabled: false },
        },
      })
    );
    expect(system).toContain('"breakfast"');
    expect(system).not.toContain('"afternoon_snack"');
  });

  it('works when the profile has no calorie target', () => {
    const { user, system } = builder.build(makeProfile({ dailyCalorieTarget: null }));
    expect(user).not.toContain('سهم کالری هر وعده');
    expect(system).toContain('JSON');
  });
});
