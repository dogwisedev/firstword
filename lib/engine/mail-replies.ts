// lib/engine/mail-replies.ts — replies in SMTP mailboxes (IMAP), checked every ~5 minutes.
// Works in every kind of workspace. A reply is a new inbox message whose In-Reply-To or
// References point at an email Firstword sent from this mailbox, or (when a mail app drops
// those headers) a message from someone this mailbox emailed in the last 30 days.
// Automatic replies and bounces don't count.
import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { decrypt } from '../core/crypto';
import type { TenantContext } from '../core/context';
import { fetchNewHeaders, type ImapSettings } from '../integrations/smtp/imap';
import { SmtpError, type SmtpSettings } from '../integrations/smtp/connection';
import { recordEvents } from './events';

const { connections: CO, messages: M, enrollments: E, campaigns: CA, senders: SE } = schema;
export type ImapMeta = { host: string; port: number; uidValidity?: string; lastUid?: number; lastCheckAt?: string; error?: string | null };
const EVERY_MS = 4.5 * 60_000, FALLBACK_DAYS = 30;

export async function checkMailboxReplies(ctx: TenantContext, now = new Date()): Promise<{ replied: number; errors: string[] }> {
  const boxes = (await db().select().from(CO).where(and(eq(CO.tenantId, ctx.tenantId), eq(CO.provider, 'smtp'), eq(CO.status, 'active'))))
    .filter(b => (b.meta as { imap?: ImapMeta }).imap?.host);
  let replied = 0; const errors: string[] = [];
  for (const box of boxes) {
    const imap = (box.meta as { imap: ImapMeta }).imap;
    if (imap.lastCheckAt && now.getTime() - Date.parse(imap.lastCheckAt) < EVERY_MS) continue;
    const save = (patch: Partial<ImapMeta>) => db().update(CO).set({ meta: sql`jsonb_set(${CO.meta}, '{imap}', (${CO.meta}->'imap') || ${JSON.stringify(patch)}::jsonb)` }).where(eq(CO.id, box.id));
    const login = JSON.parse(decrypt(box.accessTokenEnc!, `${box.tenantId}:${box.id}`)) as SmtpSettings;
    const s: ImapSettings = { host: imap.host, port: imap.port, username: login.username, password: login.password };
    let r: Awaited<ReturnType<typeof fetchNewHeaders>>;
    try { r = await fetchNewHeaders(s, { uidValidity: imap.uidValidity, lastUid: imap.lastUid }); }
    catch (err) {
      const msg = err instanceof SmtpError ? err.message : 'Couldn’t check the inbox for replies.';
      await save({ lastCheckAt: now.toISOString(), error: msg }); errors.push(`${box.externalAccountId}: ${msg}`); continue;
    }

    const own = box.externalAccountId.toLowerCase();
    const senderIds = (await db().select({ id: SE.id }).from(SE).where(and(eq(SE.tenantId, ctx.tenantId), eq(SE.mailboxConnectionId, box.id)))).map(s => s.id);
    const contacts = new Set<string>(), repliedMessages = new Set<string>(), detail = new Map<string, string>();
    for (const m of r.messages) {
      if (m.automatic || !m.from || m.from === own) continue;
      let hit = m.refs.length ? (await db().select({ id: M.id, contactId: M.contactId }).from(M)
        .where(and(eq(M.tenantId, ctx.tenantId), eq(M.channel, 'email'), inArray(M.providerMessageId, m.refs))).limit(1))[0] : undefined;
      if (!hit && senderIds.length) hit = (await db().select({ id: M.id, contactId: M.contactId }).from(M)
        .where(and(eq(M.tenantId, ctx.tenantId), eq(M.channel, 'email'), eq(M.status, 'sent'), sql`lower(${M.toAddress}) = ${m.from}`,
          inArray(M.senderId, senderIds), gte(M.sentAt, new Date(now.getTime() - FALLBACK_DAYS * 86_400_000)))).orderBy(desc(M.sentAt)).limit(1))[0];
      if (!hit?.contactId) continue;
      contacts.add(hit.contactId); repliedMessages.add(hit.id); detail.set(hit.contactId, m.from);
    }
    if (contacts.size) {
      await db().update(M).set({ repliedAt: now }).where(and(inArray(M.id, [...repliedMessages]), isNull(M.repliedAt)));
      const stopped = await db().update(E).set({ status: 'stopped', endedAt: now, endReason: 'Replied by email', nextSendAt: null })
        .where(and(eq(E.tenantId, ctx.tenantId), eq(E.status, 'active'), inArray(E.contactId, [...contacts]),
          inArray(E.campaignId, db().select({ id: CA.id }).from(CA).where(and(eq(CA.tenantId, ctx.tenantId), eq(CA.stopOnReply, true))))))
        .returning({ id: E.id, campaignId: E.campaignId, contactId: E.contactId });
      replied += stopped.length;
      await recordEvents(ctx.tenantId, stopped.map(s => ({ type: 'replied' as const, campaignId: s.campaignId, enrollmentId: s.id, contactId: s.contactId,
        detail: `Replied by email (${detail.get(s.contactId) ?? 'inbox'})` })));
    }
    await save({ uidValidity: r.uidValidity, lastUid: r.lastUid, lastCheckAt: now.toISOString(), error: null });
  }
  return { replied, errors };
}
