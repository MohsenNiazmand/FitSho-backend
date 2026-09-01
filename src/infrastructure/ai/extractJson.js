export function extractAndParseJSON(rawText) {
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');

  if (start === -1 || end === -1) {
    console.error('--- AI RAW OUTPUT: NO JSON OBJECT FOUND ---');
    console.error(rawText);
    console.error('--------------------------------------------');
    throw new Error('No JSON object found in AI response');
  }

  try {
    return JSON.parse(rawText.substring(start, end + 1));
  } catch {
    console.error('--- AI RAW OUTPUT FAILED TO PARSE ---');
    console.error(rawText);
    console.error('-------------------------------------');
    throw new Error('AI returned invalid JSON');
  }
}
