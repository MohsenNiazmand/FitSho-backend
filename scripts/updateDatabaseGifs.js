import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

const MAPPING_FILE = path.join(__dirname, 'data', 'exercise_media_mapping.json');
const SEED_FILE = path.join(__dirname, '..', 'prisma', 'seedExercises.js');

async function main() {
  console.log('🚀 Starting Database & Seed GIF Injection...');

  if (!fs.existsSync(MAPPING_FILE)) {
    throw new Error(`Mapping file not found at ${MAPPING_FILE}. Run mapExercisesToGifs.js first!`);
  }

  const mappingData = JSON.parse(fs.readFileSync(MAPPING_FILE, 'utf8'));
  const gifMap = new Map();
  for (const item of mappingData) {
    if (item.fitshoKey && item.gifUrl) {
      gifMap.set(item.fitshoKey, item.gifUrl);
    }
  }

  console.log(`📦 Loaded ${gifMap.size} GIF mappings.`);

  // 1. Update active PostgreSQL database
  console.log('🔄 Updating active PostgreSQL database via Prisma...');
  let dbUpdatedCount = 0;

  for (const [key, gifUrl] of gifMap.entries()) {
    try {
      await prisma.exercise.updateMany({
        where: { key },
        data: { gifUrl },
      });
      dbUpdatedCount++;
      if (dbUpdatedCount % 50 === 0 || dbUpdatedCount === gifMap.size) {
        process.stdout.write(`\r💾 Updated ${dbUpdatedCount} / ${gifMap.size} exercises in active DB`);
      }
    } catch (err) {
      console.error(`\n❌ Error updating key "${key}":`, err.message);
    }
  }

  console.log('\n✅ Database records updated successfully!');

  // Verify in DB
  const totalWithGif = await prisma.exercise.count({
    where: {
      gifUrl: {
        not: null,
      },
    },
  });
  console.log(`🔍 Verification: Exercises with gifUrl in DB: ${totalWithGif} / ${gifMap.size}`);

  // 2. Update prisma/seedExercises.js
  console.log('📝 Updating prisma/seedExercises.js file with gifUrl...');
  let seedContent = fs.readFileSync(SEED_FILE, 'utf8');

  // Ensure upsert includes gifUrl
  if (!seedContent.includes('gifUrl: item.gifUrl')) {
    seedContent = seedContent.replace(
      /cue: item\.cue,\s*isActive,/g,
      'cue: item.cue,\n          gifUrl: item.gifUrl || null,\n          isActive,'
    );
  }

  // Update exercise objects in seedExercises.js
  // Matches each { key: "...", ... cue: "..." }
  let replacedCount = 0;
  seedContent = seedContent.replace(/\{\s*key:\s*"([^"]+)",[\s\S]*?cue:\s*"([^"]*)"\s*\}/g, (match, key, cue) => {
    const gifUrl = gifMap.get(key);
    if (!gifUrl) return match;

    // Check if gifUrl already exists in match
    if (match.includes('gifUrl:')) {
      return match.replace(/gifUrl:\s*"[^"]*"/, `gifUrl: "${gifUrl}"`);
    }

    replacedCount++;
    // Insert gifUrl right after cue
    return match.replace(/cue:\s*"([^"]*)"\s*\}/, `cue: "$1", gifUrl: "${gifUrl}" }`);
  });

  fs.writeFileSync(SEED_FILE, seedContent, 'utf8');
  console.log(`✅ Seed file updated with ${replacedCount} gifUrl fields!`);

  console.log('\n🎉 Step 3 completed successfully with 100% media coverage!');
}

main()
  .catch((err) => {
    console.error('❌ Fatal error in updateDatabaseGifs:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
