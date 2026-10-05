// lib/backstage/queries.ts — platform-wide numbers and account lookups for Backstage.
import { and, desc, eq, gte, ilike, inArray, or, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { member, user } from '../../db/auth-schema';

const { tenants: T, connections: C, messages: M, campaigns: CA, events: EV, auditLog: A, adminNotes: N, tenantSettings: TS } = schema;
const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
const n = (x: unknown) => Number(x ?? 0);

export async function metrics() {
  const [status, plans, newAcc, signups, funnel, volume, failing, top] = await Promise.all([
    db().select({ s: T.status, n: sql<number>`count(*)`.mapWith(Number) }).from(T).groupBy(T.status),
    db().select({ p: T.plan, n: sql<number>`count(*)`.mapWith(Number) }).from(T).groupBy(T.plan),
    db().select({ d7: sql<number>`count(*) filter (where ${T.createdAt} >= ${ago(7)})`.mapWith(Number), d30: sql<number>`count(*) filter (where ${T.createdAt} >= ${ago(30)})`.mapWith(Number) }).from(T),
    db().select({ day: sql<string>`to_char(${user.createdAt}, 'YYYY-MM-DD')`, n: sql<number>`count(*)`.mapWith(Number) }).from(user).where(gte(user.createdAt, ago(30))).groupBy(sql`1`).orderBy(sql`1`),
    db().execute(sql`select
        (select count(*) from tenants) as workspaces,
        (select count(distinct tenant_id) from connections where provider = 'hubspot') as hubspot,
        (select count(distinct tenant_id) from connections where provider = 'google' and status = 'active') as gmail,
        (select count(distinct tenant_id) from campaigns where status <> 'draft') as turned_on,
        (select count(distinct tenant_id) from messages where status = 'sent') as sent`),
    db().select({
      d1: sql<number>`count(*) filter (where ${M.sentAt} >= ${ago(1)})`.mapWith(Number),
      d7: sql<number>`count(*) filter (where ${M.sentAt} >= ${ago(7)})`.mapWith(Number),
      d30: sql<number>`count(*) filter (where ${M.sentAt} >= ${ago(30)})`.mapWith(Number),
      replied30: sql<number>`count(*) filter (where ${M.sentAt} >= ${ago(30)} and ${M.repliedAt} is not null)`.mapWith(Number),
    }).from(M).where(eq(M.status, 'sent')),
    db().select({ n: sql<number>`count(*)`.mapWith(Number) }).from(C).where(eq(C.status, 'needs_reauth')),
    db().select({ id: T.id, name: T.name, sent: sql<number>`count(${M.id})`.mapWith(Number),
      unsub: sql<number>`(select count(*) from events e where e.tenant_id = ${T.id} and e.type = 'unsubscribed' and e.created_at >= ${ago(7)})`.mapWith(Number) })
      .from(T).innerJoin(M, and(eq(M.tenantId, T.id), eq(M.status, 'sent'), gte(M.sentAt, ago(7)))).groupBy(T.id).orderBy(desc(sql`count(${M.id})`)).limit(10),
  ]);
  const f = (funnel as unknown as { rows?: Record<string, unknown>[] }).rows?.[0] ?? (funnel as unknown as Record<string, unknown>[])[0] ?? {};
  const unsub30 = n((await db().select({ n: sql<number>`count(*)` }).from(EV).where(and(eq(EV.type, 'unsubscribed'), gte(EV.createdAt, ago(30)))))[0]?.n);
  return {
    status: Object.fromEntries(status.map(r => [r.s, r.n])) as Record<string, number>,
    plans: Object.fromEntries(plans.map(r => [r.p, r.n])) as Record<string, number>,
    newAccounts: newAcc[0] ?? { d7: 0, d30: 0 },
    signups,
    funnel: { workspaces: n(f.workspaces), hubspot: n(f.hubspot), gmail: n(f.gmail), turnedOn: n(f.turned_on), sent: n(f.sent) },
    volume: { ...(volume[0] ?? { d1: 0, d7: 0, d30: 0, replied30: 0 }), unsub30 },
    failingConnections: failing[0]?.n ?? 0,
    // Possible abuse: real volume with a high unsubscribe rate.
    top: top.map(t => ({ ...t, flag: t.sent >= 50 && t.unsub / t.sent >= 0.02 })),
  };
}

export async function accounts(q?: string) {
  const term = q?.trim();
  const matching = term ? db().select({ id: member.organizationId }).from(member).innerJoin(user, eq(user.id, member.userId)).where(ilike(user.email, `%${term}%`)) : null;
  const rows = await db().select({
    id: T.id, name: T.name, slug: T.slug, status: T.status, plan: T.plan, portal: T.hubspotPortalId, createdAt: T.createdAt, features: T.features,
    members: sql<number>`(select count(*) from member m where m.organization_id = ${T.id})`.mapWith(Number),
    mailboxes: sql<number>`(select count(*) from connections c where c.tenant_id = ${T.id} and c.provider = 'google' and c.status = 'active')`.mapWith(Number),
    hubspot: sql<string | null>`(select c.status from connections c where c.tenant_id = ${T.id} and c.provider = 'hubspot' limit 1)`,
    sent7: sql<number>`(select count(*) from messages x where x.tenant_id = ${T.id} and x.status = 'sent' and x.sent_at >= ${ago(7)})`.mapWith(Number),
    lastSent: sql<Date | null>`(select max(x.sent_at) from messages x where x.tenant_id = ${T.id})`,
  }).from(T)
    .where(term ? or(ilike(T.name, `%${term}%`), ilike(T.slug, `%${term}%`), eq(T.hubspotPortalId, term), eq(T.id, term), inArray(T.id, matching!)) : undefined)
    .orderBy(desc(T.createdAt)).limit(100);
  return rows;
}

export async function account(id: string) {
  const t = (await db().select().from(T).where(eq(T.id, id)).limit(1))[0];
  if (!t) return null;
  const [settings, members, conns, seqs, recent, notes, audit] = await Promise.all([
    db().select().from(TS).where(eq(TS.tenantId, id)).limit(1),
    db().select({ userId: user.id, name: user.name, email: user.email, role: member.role, banned: user.banned,
      lastSeen: sql<Date | null>`(select max(s.updated_at) from session s where s.user_id = ${user.id})` })
      .from(member).innerJoin(user, eq(user.id, member.userId)).where(eq(member.organizationId, id)),
    db().select({ provider: C.provider, account: C.externalAccountId, status: C.status, lastError: C.lastError, updatedAt: C.updatedAt }).from(C).where(eq(C.tenantId, id)),
    db().select({ id: CA.id, name: CA.name, status: CA.status,
      active: sql<number>`(select count(*) from enrollments e where e.campaign_id = ${CA.id} and e.status = 'active')`.mapWith(Number),
      sent: sql<number>`(select count(*) from messages m where m.campaign_id = ${CA.id} and m.status = 'sent')`.mapWith(Number) }).from(CA).where(eq(CA.tenantId, id)),
    db().select({ id: EV.id, type: EV.type, at: EV.createdAt, detail: EV.detail }).from(EV).where(eq(EV.tenantId, id)).orderBy(desc(EV.id)).limit(20),
    db().select().from(N).where(eq(N.tenantId, id)).orderBy(desc(N.createdAt)).limit(50),
    db().select().from(A).where(eq(A.tenantId, id)).orderBy(desc(A.createdAt)).limit(30),
  ]);
  return { tenant: t, settings: settings[0] ?? null, members, conns, seqs, recent, notes, audit };
}
