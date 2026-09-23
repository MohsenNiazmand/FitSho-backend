import { addDays, getTehranDateParts, getTehranStartOfDay } from '../../../src/application/shared/tehranTime.js';

describe('tehranTime', () => {
  it('treats 00:30 Tehran as the new Tehran day even though UTC is still the previous day', () => {
    // 2026-09-19T21:00Z = 2026-09-20 00:30 in Tehran (a Sunday)
    const now = new Date('2026-09-19T21:00:00Z');

    expect(getTehranDateParts(now).dateKey).toBe('2026-09-20');
    expect(getTehranStartOfDay(now).toISOString()).toBe('2026-09-19T20:30:00.000Z');
  });

  it('keeps 23:59 Tehran on the same Tehran day', () => {
    // 2026-09-20T20:29Z = 2026-09-20 23:59 in Tehran
    const now = new Date('2026-09-20T20:29:00Z');

    expect(getTehranStartOfDay(now).toISOString()).toBe('2026-09-19T20:30:00.000Z');
  });

  it('adds whole days', () => {
    const start = new Date('2026-09-19T20:30:00.000Z');
    expect(addDays(start, 1).toISOString()).toBe('2026-09-20T20:30:00.000Z');
    expect(addDays(start, -1).toISOString()).toBe('2026-09-18T20:30:00.000Z');
  });
});
