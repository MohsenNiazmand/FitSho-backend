import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function migratePullupBar() {
  console.log('[Migration] Checking for WorkoutProfile records with "pullup_bar"...');
  
  // Find profiles containing 'pullup_bar'
  const profiles = await prisma.workoutProfile.findMany({
    where: {
      equipment: {
        has: 'pullup_bar',
      },
    },
    select: {
      id: true,
      equipment: true,
    },
  });

  console.log(`[Migration] Found ${profiles.length} profiles to migrate.`);

  let updatedCount = 0;
  for (const profile of profiles) {
    const updatedEquipment = profile.equipment.map(eq => (eq === 'pullup_bar' ? 'pull_up_bar' : eq));
    await prisma.workoutProfile.update({
      where: { id: profile.id },
      data: {
        equipment: updatedEquipment,
      },
    });
    updatedCount++;
  }

  console.log(`[Migration] Successfully migrated ${updatedCount} WorkoutProfile records to 'pull_up_bar'.`);
  return updatedCount;
}

async function main() {
  try {
    await migratePullupBar();
  } catch (err) {
    console.error('[Migration] Migration error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('migrate_pullup_bar.js')) {
  main();
}
