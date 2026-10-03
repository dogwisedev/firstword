// lib/core/limits.ts — sending limits.
//
// Customers set limits per day in the UI. The platform ceilings below (env, never shown
// as editable) cap whatever they enter. The engine then spreads each daily cap evenly
// across the send window, so 300/day over a 10-hour window is ~3 per 5-minute run
// instead of 300 in the first run.
export type Ceilings = {
  emailsPerSenderPerDay: number;
  textsPerNumberPerDay: number;
  enrollmentsPerCampaignPerDay: number;
};

function intEnv(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function ceilings(): Ceilings {
  return {
    // Google Workspace allows ~2,000/day per user; stay well under it.
    emailsPerSenderPerDay: intEnv('CEILING_EMAILS_PER_SENDER_PER_DAY', 1500),
    // Confirm the real per-number limit with Quo before launch.
    textsPerNumberPerDay: intEnv('CEILING_TEXTS_PER_NUMBER_PER_DAY', 500),
    enrollmentsPerCampaignPerDay: intEnv('CEILING_ENROLLMENTS_PER_CAMPAIGN_PER_DAY', 5000),
  };
}

export function clamp(value: number | null | undefined, ceiling: number): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return ceiling;
  return Math.min(Math.floor(value), ceiling);
}

/**
 * How many sends one run may make so `dailyCap` is spread across the window.
 * Always at least 1 while any daily budget remains, so small caps still progress.
 */
export function perRun(dailyCap: number, windowMinutes: number, runEveryMinutes = 5): number {
  if (dailyCap <= 0) return 0;
  const runs = Math.max(1, Math.floor(windowMinutes / runEveryMinutes));
  return Math.max(1, Math.ceil(dailyCap / runs));
}

/** Warm-up ramp for a newly connected mailbox: 25/day on day 1, doubling until the cap. */
export function warmupCap(cap: number, connectedAt: Date, now = new Date()): number {
  const days = Math.max(0, Math.floor((now.getTime() - connectedAt.getTime()) / 86_400_000));
  return Math.min(cap, 25 * 2 ** days);
}
