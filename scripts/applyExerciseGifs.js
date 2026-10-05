import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DUMP_FILE = path.join(__dirname, 'data', 'exercisedb_dump.json');
const MAPPING_FILE = path.join(__dirname, 'data', 'exercise_gif_mapping.json');
const SEED_FILE = path.join(__dirname, '..', 'prisma', 'seedExercises.js');

// Hand-verified key -> ExerciseDB exerciseId mapping. Exercises not present
// in the mapping intentionally have no gifUrl.
function loadGifMap() {
  const dump = new Map(JSON.parse(fs.readFileSync(DUMP_FILE, 'utf8')).map((e) => [e.exerciseId, e]));
  const mapping = JSON.parse(fs.readFileSync(MAPPING_FILE, 'utf8'));
  const gifMap = new Map();
  for (const [key, { exerciseId }] of Object.entries(mapping)) {
    const entry = dump.get(exerciseId);
    if (!entry) throw new Error(`Unknown ExerciseDB id "${exerciseId}" for "${key}"`);
    gifMap.set(key, entry.gifUrl);
  }
  return gifMap;
}

function updateSeedFile(gifMap) {
  let content = fs.readFileSync(SEED_FILE, 'utf8');
  // Drop any existing gifUrl, then re-add the mapped ones after cue.
  content = content.replace(/,\s*gifUrl:\s*"[^"]*"(?=\s*\})/g, '');
  let applied = 0;
  content = content.replace(/\{\s*key:\s*"([^"]+)",[\s\S]*?cue:\s*"[^"]*"\s*\}/g, (match, key) => {
    const gifUrl = gifMap.get(key);
    if (!gifUrl) return match;
    applied++;
    return match.replace(/(cue:\s*"[^"]*")\s*\}$/, `$1, gifUrl: "${gifUrl}" }`);
  });
  fs.writeFileSync(SEED_FILE, content, 'utf8');
  console.log(`Seed: ${applied} gifUrl fields written`);
}

async function updateDatabase(gifMap) {
  const prisma = new PrismaClient();
  try {
    const cleared = await prisma.exercise.updateMany({
      where: { gifUrl: { not: null } },
      data: { gifUrl: null },
    });
    console.log(`DB: cleared gifUrl on ${cleared.count} exercises`);
    let applied = 0;
    for (const [key, gifUrl] of gifMap) {
      const { count } = await prisma.exercise.updateMany({ where: { key }, data: { gifUrl } });
      applied += count;
    }
    console.log(`DB: set gifUrl on ${applied} exercises`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const gifMap = loadGifMap();
  console.log(`Loaded ${gifMap.size} verified GIF mappings`);
  updateSeedFile(gifMap);
  if (process.argv.includes('--seed-only')) return;
  await updateDatabase(gifMap);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
