// lib/engine/schedule.ts — when a step may go out: inside sending hours, on sending days,
// in the contact's own timezone.
import { isValidTimezone, tzOffsetMinutes, zonedMidnight, zonedParts } from '../core/time';

export type Window = { start: number; end: number; days: string[] };

/**
 * HubSpot's contact timezone values look like "america_slash_new_york".
 * Returns a real IANA zone, or null if it can't be read.
 */
export function hubspotTimezone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (isValidTimezone(raw) && raw.includes('/')) return raw;
  const tz = raw.split('_slash_').map(part => part.split('_').map(w => (w ? w[0]!.toUpperCase() + w.slice(1) : w)).join('_')).join('/');
  return isValidTimezone(tz) && tz.includes('/') ? tz : null;
}

/** `now` if it's inside the window; otherwise the start of the next allowed window. */
export function nextSendTime(now: Date, tz: string, w: Window): Date {
  const p = zonedParts(tz, now);
  if (w.days.includes(p.day) && p.minutes >= w.start && p.minutes < w.end) return now;
  for (let add = 0; add <= 7; add++) {
    const probe = new Date(zonedMidnight(tz, now).getTime() + add * 86_400_000 + 12 * 3_600_000); // midday avoids DST edges
    const day = zonedParts(tz, probe);
    if (!w.days.includes(day.day)) continue;
    const midnight = zonedMidnight(tz, probe);
    const startAt = new Date(midnight.getTime() + w.start * 60_000);
    // DST: the offset at the target time may differ from midnight's.
    const fixed = new Date(startAt.getTime() - (tzOffsetMinutes(tz, startAt) - tzOffsetMinutes(tz, midnight)) * 60_000);
    if (fixed > now) return fixed;
  }
  return new Date(now.getTime() + 86_400_000);
}
