import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const OUTPUT_FILE = path.join(DATA_DIR, 'exercisedb_dump.json');
const BASE_URL = 'https://oss.exercisedb.dev/api/v1/exercises';

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchAllExercises() {
  console.log('🚀 Starting ExerciseDB catalog download...');

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const allExercises = [];
  let nextCursor = null;
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    let url = `${BASE_URL}?limit=25`;
    if (nextCursor) {
      url += `&after=${encodeURIComponent(nextCursor)}`;
    }

    try {
      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'FitSho-Media-Sync-Tool/1.0',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const body = await response.json();
      if (!body.success || !Array.isArray(body.data)) {
        throw new Error(`Unexpected API response structure: ${JSON.stringify(body)}`);
      }

      const items = body.data;
      allExercises.push(...items);

      process.stdout.write(
        `\r📥 Page ${page}: Downloaded ${items.length} items (Total: ${allExercises.push ? allExercises.length : 0} / ${body.meta?.total || 1500})`
      );

      if (body.meta && body.meta.hasNextPage && body.meta.nextCursor) {
        nextCursor = body.meta.nextCursor;
        page++;
        await sleep(60); // Respect rate limit
      } else {
        hasMore = false;
      }
    } catch (err) {
      console.error(`\n❌ Error fetching page ${page}:`, err.message);
      console.log('⏳ Retrying in 2 seconds...');
      await sleep(2000);
    }
  }

  console.log('\n\n✅ Finished download successfully!');
  console.log(`📦 Total exercises gathered: ${allExercises.length}`);

  // Deduplicate by exerciseId just in case
  const uniqueMap = new Map();
  for (const ex of allExercises) {
    uniqueMap.set(ex.exerciseId, ex);
  }
  const uniqueList = Array.from(uniqueMap.values());
  console.log(`🔍 Unique exercises verified: ${uniqueList.length}`);

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(uniqueList, null, 2), 'utf-8');
  console.log(`💾 Saved catalog to: ${OUTPUT_FILE}`);
}

fetchAllExercises().catch((err) => {
  console.error('\n❌ Fatal error:', err);
  process.exit(1);
});
