// lib/contacts/source.ts — where a workspace's contacts come from. The engine asks this
// module instead of HubSpot directly, so new sources (Quo, Salesforce…) plug in here.
//
//   hubspot   — contacts live in HubSpot; read live through its API
//   firstword — contacts live in Firstword's own table (spreadsheets, Quo, added by hand)
import { and, asc, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import type { TenantContext } from '../core/context';
import type { ConditionGroups, Condition } from '../../db/schema';
import { readRecords } from '../integrations/hubspot/records';
import { hubspotTimezone } from '../engine/schedule';
import { isValidTimezone } from '../core/time';
import { member } from '../../db/auth-schema';

export type Source = 'hubspot' | 'firstword';
export const sourceOf = (ctx: Pick<TenantContext, 'tenant'>): Source | null =>
  ctx.tenant.contactSource ?? (ctx.tenant.hubspotPortalId ? 'hubspot' : null);

/** Firstword mode's built-in fields. Keys match HubSpot's so messages work in both modes. */
export const FIRSTWORD_FIELDS = [
  { key: 'firstname', label: 'First name' }, { key: 'lastname', label: 'Last name' },
  { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' },
] as const;
/** Special trigger condition: "anyone new who's added" (created after the trigger started looking). */
export const ADDED = '__added';

const C = schema.contacts;
export type FwContact = typeof C.$inferSelect;

export function contactProps(c: FwContact): Record<string, string | null> {
  return { ...c.fields, firstname: c.firstName, lastname: c.lastName, email: c.email, phone: c.phone, source: c.source, owner: c.ownerSenderId };
}

/** What sending needs to know about each contact, whichever source it's in. */
export type SendContact = { props: Record<string, string | null>; email: string | null; timezone: string | null; optedOut: boolean; ownerHubspotId: string | null; ownerSenderId: string | null };

export async function contactsForSending(ctx: TenantContext, ids: string[], extraProps: string[]): Promise<Map<string, SendContact>> {
  const out = new Map<string, SendContact>();
  if (!ids.length) return out;
  if (sourceOf(ctx) === 'firstword') {
    const rows = await db().select().from(C).where(and(eq(C.tenantId, ctx.tenantId), inArray(C.id, [...new Set(ids)])));
    for (const c of rows) out.set(c.id, {
      props: contactProps(c), email: c.email, timezone: c.timezone && isValidTimezone(c.timezone) ? c.timezone : null,
      optedOut: false, ownerHubspotId: null, ownerSenderId: c.ownerSenderId,
    });
    return out;
  }
  const recs = await readRecords(ctx.tenantId, 'contacts', ids, ['email', 'firstname', 'lastname', 'phone', 'mobilephone', 'hubspot_owner_id', 'hs_timezone', 'hs_email_optout', ...extraProps]);
  for (const [id, p] of recs) out.set(id, {
    props: p, email: p.email ?? null, timezone: hubspotTimezone(p.hs_timezone), optedOut: p.hs_email_optout === 'true',
    ownerHubspotId: p.hubspot_owner_id ?? null, ownerSenderId: null,
  });
  return out;
}

// ── Conditions on Firstword contacts ────────────────────────────────────────
function matches(c: Condition, props: Record<string, string | null>, ctx: { createdAt: number; addedAfter: number | null }): boolean {
  // "Anyone new": created after the trigger was set up. (Not the search window, which looks a few minutes back.)
  if (c.property === ADDED) return ctx.addedAfter === null || ctx.createdAt >= ctx.addedAfter;
  const raw = props[c.property];
  const v = raw == null ? '' : String(raw).trim();
  const want = c.value == null ? '' : String(c.value).trim();
  const num = (x: string) => Number(x.replace(/[$,\s]/g, ''));
  const date = (x: string) => Date.parse(x);
  switch (c.operator) {
    case 'eq': return v.toLowerCase() === want.toLowerCase();
    case 'neq': return v.toLowerCase() !== want.toLowerCase();
    case 'contains': return v.toLowerCase().includes(want.toLowerCase());
    case 'known': return v !== '';
    case 'unknown': return v === '';
    case 'gt': return v !== '' && num(v) > num(want);
    case 'lt': return v !== '' && num(v) < num(want);
    case 'before': return v !== '' && date(v) < date(want);
    case 'after': return v !== '' && date(v) > date(want);
  }
}
export function contactMatches(groups: ConditionGroups, c: FwContact, addedAfter: number | null): boolean {
  const props = contactProps(c), meta = { createdAt: c.createdAt.getTime(), addedAfter };
  return groups.some(g => g.every(cond => matches(cond, props, meta)));
}

const PAGE = 500;
/** One page of Firstword contacts changed since `sinceMs` that match, oldest change first. */
export async function searchFirstword(tenantId: string, groups: ConditionGroups, sinceMs: number | null, after: string | undefined, addedAfter: number | null) {
  const offset = Number(after ?? 0) || 0;
  const rows = await db().select().from(C)
    .where(and(eq(C.tenantId, tenantId), sinceMs === null ? undefined : gte(C.updatedAt, new Date(sinceMs))))
    .orderBy(asc(C.updatedAt), asc(C.id)).limit(PAGE).offset(offset);
  return {
    hits: rows.filter(c => contactMatches(groups, c, addedAfter)).map(c => ({ id: c.id, modifiedAt: c.updatedAt.getTime() })),
    next: rows.length === PAGE ? String(offset + PAGE) : undefined,
  };
}

export async function countFirstword(tenantId: string, groups: ConditionGroups): Promise<number> {
  const rows = await db().select().from(C).where(eq(C.tenantId, tenantId)).limit(100000);
  return rows.filter(c => contactMatches(groups, c, null)).length;
}

export async function lastChangedFirstword(tenantId: string, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await db().select({ id: C.id, u: C.updatedAt }).from(C).where(and(eq(C.tenantId, tenantId), inArray(C.id, ids)));
  return new Map(rows.map(r => [r.id, r.u.getTime()]));
}

/** Firstword mode has no CRM owners: the sender for contacts with no owner is the workspace owner. */
export async function defaultSenderId(tenantId: string): Promise<string | null> {
  const r = await db().select({ id: schema.senders.id }).from(schema.senders)
    .innerJoin(member, and(eq(member.userId, schema.senders.userId), eq(member.organizationId, tenantId), eq(member.role, 'owner')))
    .where(and(eq(schema.senders.tenantId, tenantId), eq(schema.senders.active, true))).limit(1);
  return r[0]?.id ?? null;
}

/** In Firstword mode every team member who connects a mailbox is a sender. */
export async function ensureMemberSender(tenantId: string, u: { id: string; email: string; name: string | null }): Promise<string> {
  const S = schema.senders, email = u.email.toLowerCase();
  const existing = await db().select({ id: S.id }).from(S).where(and(eq(S.tenantId, tenantId), or(eq(S.userId, u.id), sql`lower(${S.email}) = ${email}`))).limit(1);
  if (existing[0]) { await db().update(S).set({ userId: u.id }).where(eq(S.id, existing[0].id)); return existing[0].id; }
  const id = crypto.randomUUID();
  await db().insert(S).values({ id, tenantId, userId: u.id, email, name: u.name });
  return id;
}
