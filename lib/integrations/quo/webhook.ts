// lib/integrations/quo/webhook.ts — texts customers send back, via Quo's webhook.
//
// Each workspace's webhook address has its own secret token, so only Quo knows it. When Quo
// also signs the request ("hmac;1;<timestamp>;<signature>", HMAC-SHA256 of
// "<timestamp>.<body>" with the webhook's key), the signature is checked as well.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { normalizePhone } from '../../contacts/clean';
import { recordEvents } from '../../engine/events';

const { enrollments: E, campaigns: CA, messages: M, suppressions: SU, contacts: CT } = schema;
const SIG_HEADERS = ['openphone-signature', 'quo-signature', 'x-quo-signature'];
const MAX_SKEW_MS = 10 * 60 * 1000;

export function verifyQuoSignature(header: string, rawBody: string, signingKey: string, now = Date.now()): boolean {
  const [scheme, version, ts, sig] = header.split(';');
  if (scheme !== 'hmac' || version !== '1' || !ts || !sig) return false;
  const tsMs = Number(ts) > 1e12 ? Number(ts) : Number(ts) * 1000;
  if (!Number.isFinite(tsMs) || Math.abs(now - tsMs) > MAX_SKEW_MS) return false;
  const keyBytes = Buffer.from(signingKey, 'base64');
  const expected = createHmac('sha256', keyBytes.length ? keyBytes : Buffer.from(signingKey)).update(`${ts}.${rawBody}`).digest('base64');
  const a = Buffer.from(expected), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const signatureHeader = (h: Headers) => SIG_HEADERS.map(n => h.get(n)).find(Boolean) ?? null;

export const STOP_WORDS = /^\s*(stop|stopall|stop all|unsubscribe|cancel|end|quit|opt ?out|revoke)\s*[.!]*\s*$/i;
export const START_WORDS = /^\s*(start|unstop|resume)\s*[.!]*\s*$/i;

type Incoming = { from: string; text: string };
export function parseIncoming(event: unknown): Incoming | null {
  const e = event as { type?: string; data?: { object?: Record<string, unknown> } };
  if (e?.type !== 'message.received') return null;
  const o = e.data?.object ?? {};
  const from = typeof o.from === 'string' ? o.from : null;
  if (!from || o.direction === 'outgoing') return null;
  const text = String(o.text ?? o.body ?? o.content ?? '');
  return { from, text };
}

/** Replies stop sequences that stop on reply; STOP opts the number out of every text. */
export async function handleIncomingText(tenantId: string, m: Incoming): Promise<{ action: 'opted_out' | 'opted_in' | 'replied' | 'none'; stopped: number }> {
  const phone = normalizePhone(m.from);
  if (!phone) return { action: 'none', stopped: 0 };
  // Who is this? Anyone we've texted at this number, plus Firstword contacts with it.
  const texted = await db().selectDistinct({ c: M.contactId }).from(M).where(and(eq(M.tenantId, tenantId), eq(M.channel, 'sms'), eq(M.toAddress, phone)));
  const owned = await db().select({ c: CT.id }).from(CT).where(and(eq(CT.tenantId, tenantId), eq(CT.phone, phone)));
  const contactIds = [...new Set([...texted, ...owned].map(r => r.c).filter((x): x is string => !!x))];

  if (START_WORDS.test(m.text)) {
    await db().delete(SU).where(and(eq(SU.tenantId, tenantId), eq(SU.channel, 'sms'), eq(SU.address, phone)));
    return { action: 'opted_in', stopped: 0 };
  }
  if (STOP_WORDS.test(m.text)) {
    await db().insert(SU).values({ tenantId, channel: 'sms', address: phone, reason: 'unsubscribed' }).onConflictDoNothing();
    const stopped = contactIds.length ? await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: 'Replied STOP to a text', nextSendAt: null })
      .where(and(eq(E.tenantId, tenantId), eq(E.status, 'active'), inArray(E.contactId, contactIds))).returning({ id: E.id, c: E.campaignId, k: E.contactId }) : [];
    await recordEvents(tenantId, stopped.map(s => ({ type: 'unsubscribed' as const, campaignId: s.c, enrollmentId: s.id, contactId: s.k, detail: `${phone} replied STOP` })));
    return { action: 'opted_out', stopped: stopped.length };
  }
  if (!contactIds.length) return { action: 'none', stopped: 0 };
  const stopped = await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: 'Replied by text', nextSendAt: null })
    .where(and(eq(E.tenantId, tenantId), eq(E.status, 'active'), inArray(E.contactId, contactIds),
      inArray(E.campaignId, db().select({ id: CA.id }).from(CA).where(and(eq(CA.tenantId, tenantId), eq(CA.stopOnReply, true))))))
    .returning({ id: E.id, c: E.campaignId, k: E.contactId });
  if (stopped.length) {
    const last = await db().select({ id: M.id }).from(M).where(and(eq(M.tenantId, tenantId), eq(M.channel, 'sms'), eq(M.toAddress, phone), isNull(M.repliedAt))).orderBy(desc(M.sentAt)).limit(1);
    if (last[0]) await db().update(M).set({ repliedAt: sql`now()` }).where(eq(M.id, last[0].id));
  }
  await recordEvents(tenantId, stopped.map(s => ({ type: 'replied' as const, campaignId: s.c, enrollmentId: s.id, contactId: s.k, detail: `Text: ${m.text.slice(0, 160)}` })));
  return { action: 'replied', stopped: stopped.length };
}
