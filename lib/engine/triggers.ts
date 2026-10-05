// lib/engine/triggers.ts — runs every active sequence's triggers for one workspace.
//
// Each trigger remembers when it last checked (lastCheckedAt). A run asks HubSpot for
// matching records changed since then (minus a 5-minute overlap for HubSpot's search
// index lag), oldest first, and enrolls or stops them. "Include existing" triggers start
// with no cursor, so their first run covers everyone who matches.
import { and, count, eq, gte, inArray, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import type { TenantContext } from '../core/context';
import { ceilings, clamp } from '../core/limits';
import { zonedMidnight } from '../core/time';
import { searchPage as hubspotSearch, dealContacts, lastChanged as hubspotLastChanged, type Hit } from '../integrations/hubspot/search';
import { searchFirstword, lastChangedFirstword, sourceOf } from '../contacts/source';
import { isUniqueViolation } from '../core/errors';
import { recordEvent } from './events';

const OVERLAP_MS = 5 * 60 * 1000;
const MAX_PAGES_PER_TRIGGER = 10;          // 1,000 records per trigger per run; the rest continue next run
const PAGE_PAUSE_MS = 150;                 // stays well under HubSpot's search rate limit

type Trigger = typeof schema.triggers.$inferSelect;
type Campaign = typeof schema.campaigns.$inferSelect;
export type TriggerSummary = { checked: number; enrolled: number; stopped: number; skipped: number; errors: string[] };

const { triggers: T, campaigns: CA, enrollments: E, campaignSteps: ST, triggerLog: L } = schema;

export async function runTriggers(ctx: TenantContext, now = new Date()): Promise<TriggerSummary> {
  const sum: TriggerSummary = { checked: 0, enrolled: 0, stopped: 0, skipped: 0, errors: [] };
  const rows = await db().select({ t: T, c: CA }).from(T).innerJoin(CA, eq(CA.id, T.campaignId))
    .where(and(eq(T.tenantId, ctx.tenantId), eq(T.active, true), eq(CA.status, 'active')));
  // Stop triggers first, so a contact who should leave isn't sent another step this run.
  rows.sort((a, b) => (a.t.kind === b.t.kind ? 0 : a.t.kind === 'stop' ? -1 : 1));
  for (const { t, c } of rows) {
    sum.checked++;
    try { await runOne(ctx, t, c, now, sum); }
    catch (err) { sum.errors.push(`${c.name}: ${(err as Error).message.slice(0, 200)}`); }
  }
  return sum;
}

async function runOne(ctx: TenantContext, t: Trigger, c: Campaign, now: Date, sum: TriggerSummary) {
  const since = t.lastCheckedAt ? t.lastCheckedAt.getTime() - OVERLAP_MS : null;
  let after: string | undefined;
  let lastSeen: number | null = null;
  let finished = false;

  for (let page = 0; page < MAX_PAGES_PER_TRIGGER; page++) {
    if (page) await new Promise(r => setTimeout(r, PAGE_PAUSE_MS));
    const { hits, next } = sourceOf(ctx) === 'firstword'
      ? await searchFirstword(ctx.tenantId, t.conditions, since, after, t.createdAt.getTime())
      : await hubspotSearch(ctx.tenantId, t.object, t.conditions, since, after);
    const outcome = t.kind === 'stop' ? await stop(ctx, t, hits, sum) : await enroll(ctx, t, c, hits, now, sum);
    if (outcome.haltedAt !== undefined) { lastSeen = outcome.haltedAt; break; }   // daily limit reached
    if (hits.length) lastSeen = hits[hits.length - 1]!.modifiedAt;
    if (!next) { finished = true; break; }
    after = next;
  }
  // Finished: next run looks from now. Cut short: continue from the last record handled.
  const cursor = finished ? now : lastSeen ? new Date(lastSeen) : t.lastCheckedAt;
  await db().update(T).set({ lastCheckedAt: cursor }).where(eq(T.id, t.id));
}

/** contactId -> dealId (or null) for this page of hits. */
async function contactsFor(ctx: TenantContext, t: Trigger, hits: Hit[]) {
  if (t.object === 'contact') return hits.map(h => ({ contactId: h.id, dealId: null as string | null, modifiedAt: h.modifiedAt }));
  const byDeal = await dealContacts(ctx.tenantId, hits.map(h => h.id), t.dealContacts);
  return hits.flatMap(h => (byDeal.get(h.id) ?? []).map(contactId => ({ contactId, dealId: h.id, modifiedAt: h.modifiedAt })));
}

async function enroll(ctx: TenantContext, t: Trigger, c: Campaign, hits: Hit[], now: Date, sum: TriggerSummary): Promise<{ haltedAt?: number }> {
  if (!hits.length) return {};
  const first = (await db().select({ delay: ST.delayMinutes }).from(ST).where(eq(ST.campaignId, c.id)).orderBy(ST.position).limit(1))[0];
  if (!first) return {};   // no steps: nothing to enroll into
  const nextSendAt = new Date(now.getTime() + first.delay * 60000);
  const dayCap = clamp(c.maxEnrollPerDay, ceilings().enrollmentsPerCampaignPerDay);
  let today = (await db().select({ n: count() }).from(E)
    .where(and(eq(E.campaignId, c.id), gte(E.enrolledAt, zonedMidnight(ctx.settings.defaultTimezone, now)))))[0]?.n ?? 0;

  const people = await contactsFor(ctx, t, hits);
  const existing = new Map((await db().select().from(E)
    .where(and(eq(E.tenantId, ctx.tenantId), eq(E.campaignId, c.id), inArray(E.contactId, [...new Set(people.map(p => p.contactId))]))))
    .map(e => [e.contactId, e]));

  // "Go through again" means the contact newly matches: one of the trigger's own properties
  // changed after they last entered. Anything else touching the record (including the
  // emails Firstword logs on the timeline) doesn't count, so a finished contact can't loop.
  const reentry = t.allowReenroll ? people.filter(p => { const prev = existing.get(p.contactId); return prev && prev.status !== 'active' && prev.status !== 'paused'; }) : [];
  const changedAt = reentry.length
    ? sourceOf(ctx) === 'firstword'
      ? await lastChangedFirstword(ctx.tenantId, [...new Set(reentry.map(p => p.contactId))])
      : await hubspotLastChanged(ctx.tenantId, t.object, [...new Set(reentry.map(p => (t.object === 'deal' ? p.dealId! : p.contactId)))], t.conditions.flat().map(c => c.property))
    : new Map<string, number>();

  for (const p of people) {
    if (today >= dayCap) {
      await log(ctx, t, c, p.contactId, p.dealId, 'skipped', 'Daily enrollment limit reached; will retry tomorrow');
      return { haltedAt: p.modifiedAt - 1 };   // pick up from this record next time
    }
    const prev = existing.get(p.contactId);
    if (prev && (!t.allowReenroll || prev.status === 'active' || prev.status === 'paused')) { continue; }   // already in it, or not allowed again
    if (prev && (changedAt.get(t.object === 'deal' ? p.dealId! : p.contactId) ?? 0) <= prev.enrolledAt.getTime()) { continue; }   // hasn't newly matched
    try {
      if (prev) {
        const r = await db().update(E).set({ status: 'active', currentStep: 1, nextSendAt, attempts: 0, lastError: null, endedAt: null, endReason: null,
          timesEnrolled: sql`${E.timesEnrolled} + 1`, enrolledAt: now, dealId: p.dealId, triggerId: t.id })
          .where(and(eq(E.id, prev.id), sql`${E.status} not in ('active','paused')`)).returning({ id: E.id });
        if (!r.length) continue;
      } else {
        await db().insert(E).values({ tenantId: ctx.tenantId, campaignId: c.id, contactId: p.contactId, dealId: p.dealId, triggerId: t.id, nextSendAt, enrolledAt: now });
      }
      existing.set(p.contactId, { status: 'active' } as never);
      today++; sum.enrolled++;
      await log(ctx, t, c, p.contactId, p.dealId, 'enrolled', null);
    } catch (err) {
      // The database allows one active sequence per contact.
      if (isUniqueViolation(err, 'enrollments_one_active_uq')) {
        sum.skipped++;
        const holder = (await db().select({ name: CA.name, status: CA.status }).from(E).innerJoin(CA, eq(CA.id, E.campaignId))
          .where(and(eq(E.tenantId, ctx.tenantId), eq(E.contactId, p.contactId), eq(E.status, 'active'))).limit(1))[0];
        await log(ctx, t, c, p.contactId, p.dealId, 'skipped', holder ? `Already in "${holder.name}"${holder.status === 'paused' ? ' (paused)' : ''}` : 'Already active in another sequence');
      } else throw err;
    }
  }
  return {};
}

async function stop(ctx: TenantContext, t: Trigger, hits: Hit[], sum: TriggerSummary): Promise<{ haltedAt?: number }> {
  if (!hits.length) return {};
  const people = await contactsFor(ctx, t, hits);
  if (!people.length) return {};
  const stopped = await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: 'Stop trigger matched', nextSendAt: null })
    .where(and(eq(E.tenantId, ctx.tenantId), eq(E.campaignId, t.campaignId), eq(E.status, 'active'), inArray(E.contactId, people.map(p => p.contactId))))
    .returning({ contactId: E.contactId, dealId: E.dealId });
  for (const s of stopped) await log(ctx, t, { id: t.campaignId } as Campaign, s.contactId, s.dealId, 'stopped', 'Stop trigger matched');
  sum.stopped += stopped.length;
  return {};
}

async function log(ctx: TenantContext, t: Trigger, c: Pick<Campaign, 'id'>, contactId: string, dealId: string | null, action: 'enrolled' | 'skipped' | 'stopped', reason: string | null) {
  await db().insert(L).values({ tenantId: ctx.tenantId, triggerId: t.id, campaignId: c.id, contactId, dealId, action, reason });
  await recordEvent(ctx.tenantId, { type: action, campaignId: c.id, contactId, detail: reason });
}
