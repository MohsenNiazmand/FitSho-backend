import { jsonrepair } from 'jsonrepair';

/**
 * Fix double commas and trailing commas that jsonrepair cannot handle.
 * e.g.  [1,,2]  ->  [1,2]
 *       {a:1,}  ->  {a:1}
 */
function fixCommas(str) {
  // Remove double (or more) commas
  let result = str.replace(/,(\s*,)+/g, ',');
  // Remove trailing commas before ] or }
  result = result.replace(/,(\s*[}\]])/g, '$1');
  return result;
}

function sanitizeJsonString(raw) {
  let result = '';
  let inString = false;
  let i = 0;
  const len = raw.length;

  while (i < len) {
    const char = raw[i];

    if (!inString) {
      if (char === '"') {
        inString = true;
        result += '"';
        i++;
      } else {
        result += char;
        i++;
      }
    } else {
      // Inside a JSON string literal
      if (char === '\\') {
        result += char;
        if (i + 1 < len) {
          result += raw[i + 1];
          i += 2;
        } else {
          i++;
        }
      } else if (char === '\n') {
        // Replace raw unescaped newline with JSON escape
        result += '\\n';
        i++;
      } else if (char === '\r') {
        result += '\\r';
        i++;
      } else if (char === '\t') {
        result += '\\t';
        i++;
      } else if (char === '"') {
        // Check if this quote is a true delimiter or an interior unescaped quote
        let j = i + 1;
        while (j < len && (raw[j] === ' ' || raw[j] === '\t' || raw[j] === '\r' || raw[j] === '\n')) {
          j++;
        }
        const nextChar = raw[j];
        const isValidDelimiter =
          nextChar === ',' || nextChar === '}' || nextChar === ']' || nextChar === ':' || j >= len;

        if (isValidDelimiter) {
          inString = false;
          result += '"';
          i++;
        } else {
          // Unescaped interior quote inside string
          result += '\\"';
          i++;
        }
      } else {
        result += char;
        i++;
      }
    }
  }

  if (inString) {
    result += '"';
  }

  return result;
}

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
    // 2. Sanitized path: handle unescaped control chars and interior quotes
    const sanitizedCandidate = sanitizeJsonString(jsonCandidate);
    try {
      return JSON.parse(sanitizedCandidate);
    } catch {
      // 3. sanitize + fixCommas + repair
      try {
        const fixed = fixCommas(sanitizedCandidate);
        const repaired = jsonrepair(fixed);
        return JSON.parse(repaired);
      } catch {
        // 4. fixCommas on original + repair
        try {
          const fixed = fixCommas(jsonCandidate);
          const repaired = jsonrepair(fixed);
          return JSON.parse(repaired);
        } catch {
          // 5. Fallback: full text sanitize + fixCommas + repair
          try {
            const sanitizedFull = sanitizeJsonString(cleanText.substring(start));
            const fixed = fixCommas(sanitizedFull);
            const fullRepaired = jsonrepair(fixed);
            return JSON.parse(fullRepaired);
          } catch (repairError) {
            console.error('--- AI RAW OUTPUT FAILED TO PARSE ---');
            console.error('Initial Error:', initialError.message);
            console.error('Repair Error:', repairError.message);
            console.error('Snippet:', jsonCandidate.substring(0, 300) + '...');
            console.error('-------------------------------------');
            throw new Error('AI returned invalid JSON');
          }
        }
      }
    }
  }
}
