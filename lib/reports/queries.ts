// lib/reports/queries.ts — numbers for the Reports and Activity pages, straight from the
// message and event records (no separate counters to drift out of date).
import { and, desc, eq, gte, lt, sql, inArray } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { zonedMidnight } from '../core/time';

const { messages: M, events: EV, campaigns: CA, campaignSteps: ST, enrollments: E, contacts: CT } = schema;
export const RANGES = [7, 30, 90] as const;
export type Range = typeof RANGES[number];
export const toRange = (v: string | undefined): Range => (RANGES.find(r => String(r) === v) ?? 30);

export function rangeStart(tz: string, days: number, now = new Date()): Date {
  return new Date(zonedMidnight(tz, now).getTime() - (days - 1) * 86_400_000);
}

export type Funnel = { sent: number; opened: number; clicked: number; replied: number; emailSent: number };
const funnelCols = {
  sent: sql<number>`count(*)`.mapWith(Number),
  emailSent: sql<number>`count(*) filter (where ${M.channel} = 'email')`.mapWith(Number),
  opened: sql<number>`count(*) filter (where ${M.firstOpenedAt} is not null)`.mapWith(Number),
  clicked: sql<number>`count(*) filter (where ${M.firstClickedAt} is not null)`.mapWith(Number),
  replied: sql<number>`count(*) filter (where ${M.repliedAt} is not null)`.mapWith(Number),
};
const sentSince = (tenantId: string, from: Date) => and(eq(M.tenantId, tenantId), eq(M.status, 'sent'), gte(M.sentAt, from));

async function eventCounts(tenantId: string, from: Date, types: ('enrolled' | 'unsubscribed')[], campaignId?: string) {
  const rows = await db().select({ c: EV.campaignId, t: EV.type, n: sql<number>`count(*)`.mapWith(Number) }).from(EV)
    .where(and(eq(EV.tenantId, tenantId), gte(EV.createdAt, from), inArray(EV.type, types), ...(campaignId ? [eq(EV.campaignId, campaignId)] : [])))
    .groupBy(EV.campaignId, EV.type);
  return rows;
}

export async function overview(tenantId: string, tz: string, days: Range) {
  const from = rangeStart(tz, days);
  const [f] = await db().select(funnelCols).from(M).where(sentSince(tenantId, from));
  const ev = await eventCounts(tenantId, from, ['enrolled', 'unsubscribed']);
  const sum = (t: string) => ev.filter(e => e.t === t).reduce((n, e) => n + e.n, 0);
  return { ...(f ?? { sent: 0, opened: 0, clicked: 0, replied: 0, emailSent: 0 }), enrolled: sum('enrolled'), unsubscribed: sum('unsubscribed') };
}

/** One row per day in the workspace's timezone, including days with nothing sent. */
export async function daily(tenantId: string, tz: string, days: Range) {
  const from = rangeStart(tz, days);
  const day = sql<string>`to_char(${M.sentAt} at time zone ${tz}, 'YYYY-MM-DD')`;
  // Group by position: a parameterised expression repeated in GROUP BY gets a different
  // placeholder number, and Postgres then treats it as a different expression.
  const rows = await db().select({ day, sent: funnelCols.sent, replied: funnelCols.replied }).from(M).where(sentSince(tenantId, from)).groupBy(sql`1`);
  const by = new Map(rows.map(r => [r.day, r]));
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(from.getTime() + i * 86_400_000 + 12 * 3_600_000);
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    return { day: key, sent: by.get(key)?.sent ?? 0, replied: by.get(key)?.replied ?? 0 };
  });
}

export async function bySequence(tenantId: string, tz: string, days: Range) {
  const from = rangeStart(tz, days);
  const [seqs, funnels, ev, active] = await Promise.all([
    db().select({ id: CA.id, name: CA.name, status: CA.status }).from(CA).where(eq(CA.tenantId, tenantId)),
    db().select({ c: M.campaignId, ...funnelCols }).from(M).where(sentSince(tenantId, from)).groupBy(M.campaignId),
    eventCounts(tenantId, from, ['enrolled', 'unsubscribed']),
    db().select({ c: E.campaignId, n: sql<number>`count(*)`.mapWith(Number) }).from(E).where(and(eq(E.tenantId, tenantId), eq(E.status, 'active'))).groupBy(E.campaignId),
  ]);
  const f = new Map(funnels.map(r => [r.c, r]));
  const a = new Map(active.map(r => [r.c, r.n]));
  return seqs.map(s => ({
    ...s, ...(f.get(s.id) ?? { sent: 0, opened: 0, clicked: 0, replied: 0, emailSent: 0 }),
    enrolled: ev.filter(e => e.c === s.id && e.t === 'enrolled').reduce((n, e) => n + e.n, 0),
    unsubscribed: ev.filter(e => e.c === s.id && e.t === 'unsubscribed').reduce((n, e) => n + e.n, 0),
    active: a.get(s.id) ?? 0,
  })).filter(s => s.status !== 'archived' || s.sent > 0).sort((x, y) => y.sent - x.sent || x.name.localeCompare(y.name));
}

/** Per step, and per A/B version within a step. */
export async function byStep(tenantId: string, campaignId: string, tz: string, days: Range) {
  const from = rangeStart(tz, days);
  const steps = await db().select().from(ST).where(and(eq(ST.tenantId, tenantId), eq(ST.campaignId, campaignId))).orderBy(ST.position);
  const rows = await db().select({ step: M.stepId, variant: M.variant, ...funnelCols }).from(M)
    .where(and(sentSince(tenantId, from), eq(M.campaignId, campaignId))).groupBy(M.stepId, M.variant);
  return steps.map(st => {
    const vs = rows.filter(r => r.step === st.id).sort((a, b) => a.variant.localeCompare(b.variant));
    const total = vs.reduce((t, v) => ({ sent: t.sent + v.sent, emailSent: t.emailSent + v.emailSent, opened: t.opened + v.opened, clicked: t.clicked + v.clicked, replied: t.replied + v.replied }),
      { sent: 0, emailSent: 0, opened: 0, clicked: 0, replied: 0 });
    return { id: st.id, position: st.position, channel: st.channel, format: st.format, subject: st.subject, ...total,
      variants: vs.map(({ step: _s, ...v }) => v), testing: (st.variants?.length ?? 0) > 0 };
  });
}

export const EVENT_TYPES = ['enrolled', 'sent', 'opened', 'clicked', 'replied', 'unsubscribed', 'stopped', 'completed', 'failed', 'skipped'] as const;

export async function activity(tenantId: string, f: { campaignId?: string; type?: string; before?: number; limit?: number }) {
  const limit = Math.min(f.limit ?? 50, 200);
  // Spreadsheet and Quo contacts live in Firstword, so they can be shown by name (HubSpot IDs simply don't match).
  const rows = await db().select({ id: EV.id, type: EV.type, at: EV.createdAt, contactId: EV.contactId, detail: EV.detail, campaignId: EV.campaignId, campaign: CA.name,
      contactName: sql<string | null>`nullif(trim(coalesce(${CT.firstName}, '') || ' ' || coalesce(${CT.lastName}, '')), '')`, contactAddress: sql<string | null>`coalesce(${CT.email}, ${CT.phone})` })
    .from(EV).leftJoin(CA, eq(CA.id, EV.campaignId)).leftJoin(CT, and(eq(CT.tenantId, EV.tenantId), eq(CT.id, EV.contactId)))
    .where(and(eq(EV.tenantId, tenantId),
      ...(f.campaignId ? [eq(EV.campaignId, f.campaignId)] : []),
      ...(f.type && (EVENT_TYPES as readonly string[]).includes(f.type) ? [eq(EV.type, f.type as typeof EVENT_TYPES[number])] : []),
      ...(f.before ? [lt(EV.id, f.before)] : [])))
    .orderBy(desc(EV.id)).limit(limit + 1);
  return { events: rows.slice(0, limit), more: rows.length > limit };
}
