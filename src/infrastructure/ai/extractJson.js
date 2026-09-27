import { jsonrepair } from 'jsonrepair';

export function extractAndParseJSON(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('No JSON object found in AI response');
  }

  // Strip DeepSeek-style thought blocks if present outside or inside
  let cleanText = rawText.replace(/<thought>[\s\S]*?<\/thought>/gi, '').trim();

  // Strip markdown code fences if present
  cleanText = cleanText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const start = cleanText.indexOf('{');
  if (start === -1) {
    console.error('--- AI RAW OUTPUT: NO JSON OBJECT FOUND ---');
    console.error(rawText);
    console.error('--------------------------------------------');
    throw new Error('No JSON object found in AI response');
  }

  const end = cleanText.lastIndexOf('}');
  const jsonCandidate = end > start ? cleanText.substring(start, end + 1) : cleanText.substring(start);

  // 1. Fast path: try standard JSON.parse first
  try {
    return JSON.parse(jsonCandidate);
  } catch (initialError) {
    // 2. Repair path: try repairing jsonCandidate with jsonrepair
    try {
      const repaired = jsonrepair(jsonCandidate);
      return JSON.parse(repaired);
    } catch {
      // 3. Fallback: if jsonCandidate was cut off at an inner '}', try repairing from start to end of text
      try {
        const fullRepaired = jsonrepair(cleanText.substring(start));
        return JSON.parse(fullRepaired);
      } catch (repairError) {
        console.error('--- AI RAW OUTPUT FAILED TO PARSE ---');
        console.error('Initial Error:', initialError.message);
        console.error('Repair Error:', repairError.message);
        console.error('Snippet:', jsonCandidate.substring(0, 150) + '...');
        console.error('-------------------------------------');
        throw new Error('AI returned invalid JSON');
      }
    }
  }
}
