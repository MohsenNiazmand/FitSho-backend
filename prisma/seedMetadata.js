import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const initialMetadata = [
  // 1. muscle_group
  { type: 'muscle_group', key: 'chest', labelFa: 'سینه', labelEn: 'Chest', order: 1, icon: 'chest' },
  { type: 'muscle_group', key: 'back', labelFa: 'پشت', labelEn: 'Back', order: 2, icon: 'back' },
  { type: 'muscle_group', key: 'legs', labelFa: 'پا', labelEn: 'Legs', order: 3, icon: 'legs' },
  { type: 'muscle_group', key: 'arms', labelFa: 'بازو', labelEn: 'Arms', order: 4, icon: 'arms' },
  { type: 'muscle_group', key: 'shoulders', labelFa: 'سرشانه', labelEn: 'Shoulders', order: 5, icon: 'shoulders' },
  { type: 'muscle_group', key: 'core', labelFa: 'میان‌تنه و شکم', labelEn: 'Core', order: 6, icon: 'core' },
  { type: 'muscle_group', key: 'glutes', labelFa: 'باسن', labelEn: 'Glutes', order: 7, icon: 'glutes' },
  { type: 'muscle_group', key: 'calves', labelFa: 'ساق پا', labelEn: 'Calves', order: 8, icon: 'calves' },
  { type: 'muscle_group', key: 'full_body', labelFa: 'تمام بدن', labelEn: 'Full Body', order: 9, icon: 'full_body' },

  // 2. exercise_category
  { type: 'exercise_category', key: 'strength', labelFa: 'قدرتی', labelEn: 'Strength', order: 1, icon: 'dumbbell' },
  { type: 'exercise_category', key: 'cardio', labelFa: 'هوازی', labelEn: 'Cardio', order: 2, icon: 'heart_pulse' },
  { type: 'exercise_category', key: 'flexibility', labelFa: 'انعطاف‌پذیری', labelEn: 'Flexibility', order: 3, icon: 'stretch' },
  { type: 'exercise_category', key: 'mobility', labelFa: 'پویایی و تحرک‌پذیری', labelEn: 'Mobility', order: 4, icon: 'mobility' },
  { type: 'exercise_category', key: 'balance', labelFa: 'تعادل', labelEn: 'Balance', order: 5, icon: 'balance' },
  { type: 'exercise_category', key: 'plyometric', labelFa: 'پلیومتریک', labelEn: 'Plyometric', order: 6, icon: 'jump' },

  // 3. movement_pattern
  { type: 'movement_pattern', key: 'push', labelFa: 'فشاری (Push)', labelEn: 'Push', order: 1 },
  { type: 'movement_pattern', key: 'pull', labelFa: 'کششی (Pull)', labelEn: 'Pull', order: 2 },
  { type: 'movement_pattern', key: 'squat', labelFa: 'اسکات (Squat)', labelEn: 'Squat', order: 3 },
  { type: 'movement_pattern', key: 'hinge', labelFa: 'لولا / خم شدن (Hinge)', labelEn: 'Hinge', order: 4 },
  { type: 'movement_pattern', key: 'lunge', labelFa: 'لانج (Lunge)', labelEn: 'Lunge', order: 5 },
  { type: 'movement_pattern', key: 'core', labelFa: 'میان‌تنه (Core)', labelEn: 'Core', order: 6 },
  { type: 'movement_pattern', key: 'carry', labelFa: 'حمل بار (Carry)', labelEn: 'Carry', order: 7 },
  { type: 'movement_pattern', key: 'rotation', labelFa: 'چرخشی (Rotation)', labelEn: 'Rotation', order: 8 },

  // 4. discipline (Canonical 5 Disciplines)
  { type: 'discipline', key: 'bodybuilding', labelFa: 'بدنسازی', labelEn: 'Bodybuilding', order: 1, icon: 'dumbbell' },
  { type: 'discipline', key: 'fitness', labelFa: 'فیتنس و تناسب اندام', labelEn: 'Fitness', order: 2, icon: 'fitness' },
  { type: 'discipline', key: 'corrective', labelFa: 'حرکات اصلاحی', labelEn: 'Corrective Exercise', order: 3, icon: 'corrective' },
  { type: 'discipline', key: 'cardio', labelFa: 'کاردیو و سلامت قلب', labelEn: 'Cardio', order: 4, icon: 'heart_pulse' },
  { type: 'discipline', key: 'flexibility', labelFa: 'انعطاف‌پذیری و تحرک‌پذیری', labelEn: 'Flexibility & Mobility', order: 5, icon: 'stretch' },

  // 5. workout_type (Synchronized with disciplines + backward compatibility)
  { type: 'workout_type', key: 'bodybuilding', labelFa: 'بدنسازی', labelEn: 'Bodybuilding', order: 1 },
  { type: 'workout_type', key: 'fitness', labelFa: 'فیتنس', labelEn: 'Fitness', order: 2 },
  { type: 'workout_type', key: 'corrective', labelFa: 'حرکات اصلاحی', labelEn: 'Corrective', order: 3 },
  { type: 'workout_type', key: 'cardio', labelFa: 'کاردیو', labelEn: 'Cardio', order: 4 },
  { type: 'workout_type', key: 'flexibility', labelFa: 'انعطاف‌پذیری', labelEn: 'Flexibility', order: 5 },
  { type: 'workout_type', key: 'strength_training', labelFa: 'تمرین قدرتی', labelEn: 'Strength Training', order: 6 },
  { type: 'workout_type', key: 'HIIT', labelFa: 'اینتروال شدید (HIIT)', labelEn: 'HIIT', order: 7 },
  { type: 'workout_type', key: 'circuit', labelFa: 'تمرین دایره‌ای', labelEn: 'Circuit', order: 8 },
  { type: 'workout_type', key: 'endurance', labelFa: 'استقامتی', labelEn: 'Endurance', order: 9 },
  { type: 'workout_type', key: 'yoga', labelFa: 'یوگا', labelEn: 'Yoga', order: 10 },
  { type: 'workout_type', key: 'pilates', labelFa: 'پیلاتس', labelEn: 'Pilates', order: 11 },
  { type: 'workout_type', key: 'crossfit', labelFa: 'کراس‌فیت', labelEn: 'CrossFit', order: 12 },

  // 6. location (Locations for workout generation and admin panel)
  { type: 'location', key: 'gym', labelFa: 'باشگاه ورزشی', labelEn: 'Gym', order: 1, icon: 'gym' },
  { type: 'location', key: 'home', labelFa: 'خانه', labelEn: 'Home', order: 2, icon: 'home' },

  // 7. equipment
  { type: 'equipment', key: 'none', labelFa: 'وزن بدن (بدون ابزار)', labelEn: 'Bodyweight (None)', order: 1, icon: 'bodyweight' },
  { type: 'equipment', key: 'bodyweight', labelFa: 'وزن بدن', labelEn: 'Bodyweight', order: 2, icon: 'bodyweight' },
  { type: 'equipment', key: 'dumbbell', labelFa: 'دمبل', labelEn: 'Dumbbell', order: 3, icon: 'dumbbell' },
  { type: 'equipment', key: 'barbell', labelFa: 'هالتر', labelEn: 'Barbell', order: 4, icon: 'barbell' },
  { type: 'equipment', key: 'cable', labelFa: 'سیم‌کش', labelEn: 'Cable', order: 5, icon: 'cable' },
  { type: 'equipment', key: 'resistance_band', labelFa: 'کش تمرینی / کش مقاومت', labelEn: 'Resistance Band', order: 6, icon: 'band' },
  { type: 'equipment', key: 'machine', labelFa: 'دستگاه بدنسازی', labelEn: 'Machine', order: 7, icon: 'machine' },
  { type: 'equipment', key: 'kettlebell', labelFa: 'کتل‌بل', labelEn: 'Kettlebell', order: 8, icon: 'kettlebell' },
  { type: 'equipment', key: 'pull_up_bar', labelFa: 'میله بارفیکس', labelEn: 'Pull-up Bar', order: 9, icon: 'pullup' },
  { type: 'equipment', key: 'bench', labelFa: 'نیمکت ورزشی', labelEn: 'Bench', order: 10, icon: 'bench' },
  { type: 'equipment', key: 'mat', labelFa: 'مت ورزشی', labelEn: 'Exercise Mat', order: 11, icon: 'mat' },
  { type: 'equipment', key: 'treadmill', labelFa: 'تردمیل', labelEn: 'Treadmill', order: 12, icon: 'treadmill' },
  { type: 'equipment', key: 'stationary_bike', labelFa: 'دوچرخه ثابت', labelEn: 'Stationary Bike', order: 13, icon: 'bike' },
  { type: 'equipment', key: 'jump_rope', labelFa: 'طناب زدن', labelEn: 'Jump Rope', order: 14, icon: 'rope' },

  // 8. injury_type
  { type: 'injury_type', key: 'knee', labelFa: 'زانو', labelEn: 'Knee', order: 1 },
  { type: 'injury_type', key: 'shoulder', labelFa: 'شانه', labelEn: 'Shoulder', order: 2 },
  { type: 'injury_type', key: 'lower_back', labelFa: 'گودی کمر / کمر', labelEn: 'Lower Back', order: 3 },
  { type: 'injury_type', key: 'upper_back', labelFa: 'بالای کمر و کول', labelEn: 'Upper Back', order: 4 },
  { type: 'injury_type', key: 'ankle', labelFa: 'مچ پا', labelEn: 'Ankle', order: 5 },
  { type: 'injury_type', key: 'wrist', labelFa: 'مچ دست', labelEn: 'Wrist', order: 6 },
  { type: 'injury_type', key: 'neck', labelFa: 'گردن', labelEn: 'Neck', order: 7 },
  { type: 'injury_type', key: 'hip', labelFa: 'لگن و ران', labelEn: 'Hip', order: 8 },
  { type: 'injury_type', key: 'elbow', labelFa: 'آرنج', labelEn: 'Elbow', order: 9 },

  // 9. goal
  { type: 'goal', key: 'muscle_gain', labelFa: 'عضله‌سازی و افزایش حجم (هیپرتروفی)', labelEn: 'Muscle Gain', order: 1 },
  { type: 'goal', key: 'fat_loss', labelFa: 'کاهش چربی و وزن', labelEn: 'Fat Loss', order: 2 },
  { type: 'goal', key: 'weight_loss', labelFa: 'کاهش وزن و لاغری', labelEn: 'Weight Loss', order: 3 },
  { type: 'goal', key: 'strength', labelFa: 'افزایش حداکثر قدرت عضلانی', labelEn: 'Strength', order: 4 },
  { type: 'goal', key: 'general_fitness', labelFa: 'تناسب اندام و سلامت عمومی', labelEn: 'General Fitness', order: 5 },
  { type: 'goal', key: 'endurance', labelFa: 'افزایش استقامت قلبی-عروقی', labelEn: 'Endurance', order: 6 },
  { type: 'goal', key: 'flexibility', labelFa: 'افزایش انعطاف‌پذیری و تحرک‌پذیری', labelEn: 'Flexibility', order: 7 },
  { type: 'goal', key: 'pain_relief', labelFa: 'کاهش درد و بازتوانی عضلانی', labelEn: 'Pain Relief', order: 8 },
  { type: 'goal', key: 'posture_correction', labelFa: 'اصلاح پاسچر و ساختار قامتی', labelEn: 'Posture Correction', order: 9 },
  { type: 'goal', key: 'rehabilitation', labelFa: 'توانبخشی و اصلاح آسیب', labelEn: 'Rehabilitation', order: 10 },

  // 10. difficulty_level
  { type: 'difficulty_level', key: 'beginner', labelFa: 'مبتدی', labelEn: 'Beginner', order: 1 },
  { type: 'difficulty_level', key: 'intermediate', labelFa: 'متوسط', labelEn: 'Intermediate', order: 2 },
  { type: 'difficulty_level', key: 'advanced', labelFa: 'پیشرفته', labelEn: 'Advanced', order: 3 },
  { type: 'difficulty_level', key: 'elite', labelFa: 'حرفه‌ای', labelEn: 'Elite', order: 4 },
];

export async function seedMetadata() {
  console.log('[Seed] Seeding app metadata items...');
  let count = 0;

  for (const item of initialMetadata) {
    await prisma.appMetadataItem.upsert({
      where: {
        type_key: {
          type: item.type,
          key: item.key,
        },
      },
      update: {
        labelFa: item.labelFa,
        labelEn: item.labelEn,
        order: item.order,
        icon: item.icon || null,
        isActive: true,
      },
      create: {
        type: item.type,
        key: item.key,
        labelFa: item.labelFa,
        labelEn: item.labelEn,
        order: item.order,
        icon: item.icon || null,
        isActive: true,
      },
    });
    count++;
  }

  // Ensure version record exists and increment to notify clients
  const existingVersion = await prisma.appMetadataVersion.findFirst();
  let currentVersion = 1;
  if (!existingVersion) {
    const created = await prisma.appMetadataVersion.create({
      data: {
        version: 1,
      },
    });
    currentVersion = created.version;
    console.log('[Seed] Initialized AppMetadataVersion to 1');
  } else {
    const updated = await prisma.appMetadataVersion.update({
      where: { id: existingVersion.id },
      data: {
        version: { increment: 1 },
      },
    });
    currentVersion = updated.version;
    console.log(`[Seed] Incremented AppMetadataVersion to: ${currentVersion}`);
  }

  console.log(`[Seed] Seeded ${count} metadata items across categories. AppMetadataVersion is now ${currentVersion}.`);
  return currentVersion;
}

async function main() {
  try {
    await seedMetadata();
  } catch (error) {
    console.error('Metadata seeding error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('seedMetadata.js')) {
  main();
}
