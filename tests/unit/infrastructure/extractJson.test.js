import { extractAndParseJSON } from '../../../src/infrastructure/ai/extractJson.js';

describe('extractAndParseJSON', () => {
  it('parses clean valid JSON correctly', () => {
    const raw = '{"hello": "world", "count": 42}';
    expect(extractAndParseJSON(raw)).toEqual({ hello: 'world', count: 42 });
  });

  it('strips <thought> blocks before parsing', () => {
    const raw = '<thought>Let me think about calories...</thought>{"calories": 2000}';
    expect(extractAndParseJSON(raw)).toEqual({ calories: 2000 });
  });

  it('strips markdown code fences before parsing', () => {
    const raw = '```json\n{"meal": "breakfast"}\n```';
    expect(extractAndParseJSON(raw)).toEqual({ meal: 'breakfast' });
  });

  it('repairs missing comma between array elements (the user bug)', () => {
    const raw = '{"days": [{"day": "saturday"} {"day": "sunday"}]}';
    const parsed = extractAndParseJSON(raw);
    expect(parsed.days).toHaveLength(2);
    expect(parsed.days[0].day).toBe('saturday');
    expect(parsed.days[1].day).toBe('sunday');
  });

  it('repairs unescaped double quotes inside Persian text', () => {
    const raw = '{"title": "خوراک "قزل‌آلا" با برنج", "calories": 500}';
    const parsed = extractAndParseJSON(raw);
    expect(parsed.calories).toBe(500);
    expect(typeof parsed.title).toBe('string');
  });

  it('repairs trailing commas in objects and arrays', () => {
    const raw = '{"items": [1, 2, ], "extra": true, }';
    const parsed = extractAndParseJSON(raw);
    expect(parsed.items).toEqual([1, 2]);
    expect(parsed.extra).toBe(true);
  });

  it('repairs truncated / unclosed JSON structure', () => {
    const raw = '{"_reasoning": "done", "days": [{"day": "saturday", "meals": {"breakfast": {"calories": 300}';
    const parsed = extractAndParseJSON(raw);
    expect(parsed._reasoning).toBe('done');
    expect(parsed.days[0].day).toBe('saturday');
    expect(parsed.days[0].meals.breakfast.calories).toBe(300);
  });

  it('repairs unescaped newlines inside string literals', () => {
    const raw = '{"_reasoning": "خط اول محاسبه\nخط دوم محاسبه", "calories": 2500}';
    const parsed = extractAndParseJSON(raw);
    expect(parsed.calories).toBe(2500);
    expect(parsed._reasoning).toContain('خط اول');
    expect(parsed._reasoning).toContain('خط دوم');
  });

  it('throws an error if no JSON object is found', () => {
    expect(() => extractAndParseJSON('No json here at all')).toThrow('No JSON object found in AI response');
    expect(() => extractAndParseJSON('')).toThrow('No JSON object found in AI response');
  });
});
