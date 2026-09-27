import { PrismaClient } from '@prisma/client';
import { EXERCISE_CATALOG } from '../src/application/workout/exerciseCatalog.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  console.log(`Found ${EXERCISE_CATALOG.length} exercises in legacy catalog.`);

  // To be safe and idempotent, we'll upsert based on the unique 'key'
  let created = 0;
  let updated = 0;

  for (const item of EXERCISE_CATALOG) {
    const data = {
      key: item.id,
      name: item.name,
      category: item.category,
      pattern: item.pattern,
      primaryMuscle: item.primaryMuscle,
      secondaryMuscles: item.secondaryMuscles || [],
      equipment: item.equipment || [],
      locations: item.locations || [],
      levels: item.levels || [],
      disciplines: item.disciplines || [],
      contraindications: item.contraindications || [],
      cue: item.cue || null,
      isActive: true,
    };

    try {
      const existing = await prisma.exercise.findUnique({
        where: { key: data.key },
      });

      if (existing) {
        await prisma.exercise.update({
          where: { key: data.key },
          data,
        });
        updated++;
      } else {
        await prisma.exercise.create({
          data,
        });
        created++;
      }
    } catch (err) {
      console.error(`Failed to seed exercise ${data.key}:`, err.message);
    }
  }

  console.log(`Seed completed successfully!`);
  console.log(`Created: ${created}`);
  console.log(`Updated: ${updated}`);
}

main()
  .catch((e) => {
    console.error('Seed script failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
