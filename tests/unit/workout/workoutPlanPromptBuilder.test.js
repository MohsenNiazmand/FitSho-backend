import { WorkoutPlanPromptBuilder } from '../../../src/application/workout/WorkoutPlanPromptBuilder.js';

describe('WorkoutPlanPromptBuilder Unit Tests', () => {
  let builder;

  beforeEach(() => {
    builder = new WorkoutPlanPromptBuilder();
  });

  test('should build system and user prompts with passive injury notes inside triple quotes', () => {
    const mockDietProfile = {
      age: 28,
      gender: 'male',
      heightCm: 175,
      weightKg: 75,
      bmi: 24.5,
    };

    const mockWorkoutProfile = {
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

    const { systemPrompt, userPrompt } = builder.build({
      dietProfile: mockDietProfile,
      workoutProfile: mockWorkoutProfile,
      allowedExercises: mockAllowed,
    });

    expect(systemPrompt).toContain('مربی ارشد بدنسازی');
    expect(userPrompt).toContain('سن 28 سال');
    expect(userPrompt).toContain('db_bench');
    expect(userPrompt).toContain('"""\nدرد خفیف فصلی در فیله کمر\n"""');
  });
});
