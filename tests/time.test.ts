import { describe, it, expect } from 'vitest';
import { tzOffsetMinutes, zonedMidnight, zonedParts, isValidTimezone } from '../lib/core/time';

describe('timezones', () => {
  it('knows offsets across daylight saving', () => {
    expect(tzOffsetMinutes('America/New_York', new Date('2026-01-15T12:00:00Z'))).toBe(-300);
    expect(tzOffsetMinutes('America/New_York', new Date('2026-07-15T12:00:00Z'))).toBe(-240);
    expect(tzOffsetMinutes('Asia/Kolkata', new Date('2026-07-15T12:00:00Z'))).toBe(330);
  });
  it('finds local midnight and the local day', () => {
    expect(zonedMidnight('America/Los_Angeles', new Date('2026-03-10T06:30:00Z')).toISOString()).toBe('2026-03-09T07:00:00.000Z');
    expect(zonedParts('America/Chicago', new Date('2026-10-05T03:30:00Z'))).toMatchObject({ day: 'Sun', minutes: 22 * 60 + 30 });
  });
  it('validates zone names', () => {
    expect(isValidTimezone('Europe/Madrid')).toBe(true);
    expect(isValidTimezone('Mars/Olympus')).toBe(false);
  });
});
