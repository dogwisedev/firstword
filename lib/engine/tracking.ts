// lib/engine/tracking.ts — opens, clicks and unsubscribes from signed links in sent emails.
// Every link is signed, so nobody can forge one to unsubscribe someone else or redirect
// people through Firstword to a site we didn't send them to.
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { verify } from '../core/crypto';
import { recordEvent } from './events';

const { messages: M, enrollments: E, suppressions: SU } = schema;

export function readToken(token: string, kind: 'o' | 'c' | 'u'): string[] | null {
  const raw = verify(decodeURIComponent(token));
  if (!raw) return null;
  const parts = raw.split('|');
  return parts[0] === kind ? parts.slice(1) : null;
}

export async function recordOpen(tenantId: string, messageId: string) {
  const m = await db().update(M).set({ openCount: sql`${M.openCount} + 1`, firstOpenedAt: sql`coalesce(${M.firstOpenedAt}, now())` })
    .where(and(eq(M.tenantId, tenantId), eq(M.id, messageId))).returning({ c: M.campaignId, e: M.enrollmentId, k: M.contactId, to: M.toAddress });
  if (m[0]) await recordEvent(tenantId, { type: 'opened', campaignId: m[0].c, enrollmentId: m[0].e, messageId, contactId: m[0].k, detail: m[0].to });
}

export async function recordClick(tenantId: string, messageId: string, url: string) {
  const m = await db().update(M).set({ clickCount: sql`${M.clickCount} + 1`, firstClickedAt: sql`coalesce(${M.firstClickedAt}, now())` })
    .where(and(eq(M.tenantId, tenantId), eq(M.id, messageId))).returning({ c: M.campaignId, e: M.enrollmentId, k: M.contactId });
  if (m[0]) await recordEvent(tenantId, { type: 'clicked', campaignId: m[0].c, enrollmentId: m[0].e, messageId, contactId: m[0].k, detail: url });
}

/** Suppresses the address in this workspace and stops every active sequence for the contact. */
export async function unsubscribe(tenantId: string, enrollmentId: string, email: string): Promise<boolean> {
  const enr = (await db().select().from(E).where(and(eq(E.tenantId, tenantId), eq(E.id, enrollmentId))).limit(1))[0];
  await db().insert(SU).values({ tenantId, channel: 'email', address: email.toLowerCase(), reason: 'unsubscribed' }).onConflictDoNothing();
  if (enr) {
    await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: 'Contact unsubscribed', nextSendAt: null })
      .where(and(eq(E.tenantId, tenantId), eq(E.contactId, enr.contactId), eq(E.status, 'active')));
    await recordEvent(tenantId, { type: 'unsubscribed', campaignId: enr.campaignId, enrollmentId: enr.id, contactId: enr.contactId, detail: email.toLowerCase() });
  }
  return true;
}

export async function isUnsubscribed(tenantId: string, email: string) {
  return (await db().select({ a: SU.address }).from(SU).where(and(eq(SU.tenantId, tenantId), eq(SU.channel, 'email'), eq(SU.address, email.toLowerCase()))).limit(1)).length > 0;
}
