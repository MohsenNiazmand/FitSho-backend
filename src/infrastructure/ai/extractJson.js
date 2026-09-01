export function extractAndParseJSON(rawText) {
  // Strip DeepSeek-style thought blocks if present outside the JSON
  let cleanText = rawText.replace(/<thought>[\s\S]*?<\/thought>/gi, '').trim();

  const start = cleanText.indexOf('{');
  const end = cleanText.lastIndexOf('}');

  if (start === -1 || end === -1) {
    console.error('--- AI RAW OUTPUT: NO JSON OBJECT FOUND ---');
    console.error(rawText);
    console.error('--------------------------------------------');
    throw new Error('No JSON object found in AI response');
  }

  const jsonCandidate = cleanText.substring(start, end + 1);

  try {
    return JSON.parse(jsonCandidate);
  } catch (error) {
    console.error('--- AI RAW OUTPUT FAILED TO PARSE ---');
    console.error('Error:', error.message);
    console.error('Snippet:', jsonCandidate.substring(0, 100) + '...');
    console.error('-------------------------------------');
    throw new Error('AI returned invalid JSON');
  }
}
