// lib/core/time.ts — timezone maths without a date library.

/** Minutes the zone is ahead of UTC at that instant (e.g. -300 for New York in winter). */
export function tzOffsetMinutes(tz: string, at: Date = new Date()): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at).map(x => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Local date parts in a zone: weekday (Mon..Sun), minutes since midnight, and the date. */
export function zonedParts(tz: string, at: Date = new Date()) {
  const local = new Date(at.getTime() + tzOffsetMinutes(tz, at) * 60000);
  const day = (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const)[local.getUTCDay()]!;
  return { day, minutes: local.getUTCHours() * 60 + local.getUTCMinutes(), y: local.getUTCFullYear(), m: local.getUTCMonth(), d: local.getUTCDate() };
}

/** The UTC instant of local midnight today in the zone (DST-safe). */
export function zonedMidnight(tz: string, at: Date = new Date()): Date {
  const { y, m, d } = zonedParts(tz, at);
  const guess = Date.UTC(y, m, d);
  return new Date(guess - tzOffsetMinutes(tz, new Date(guess)) * 60000);
}

export function isValidTimezone(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
