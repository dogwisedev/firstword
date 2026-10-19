// lib/engine/sms.ts — sending one text step through Quo.
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../core/db';
import type { TenantContext } from '../core/context';
import { zonedMidnight } from '../core/time';
import { sendText, QuoApiError, QUO_ERRORS } from '../integrations/quo/api';
import { markQuoBroken, quoUserFor, type QuoMeta } from '../integrations/quo/connection';
import { fillFields, type Values } from './render';
import { recordEvent } from './events';
import { pickVersion, versionsOf } from './variants';

const { messages: M } = schema;
export const OPT_OUT_LINE = 'Reply STOP to opt out.';
type Enr = typeof schema.enrollments.$inferSelect; type Camp = typeof schema.campaigns.$inferSelect; type Step = typeof schema.campaignSteps.$inferSelect;

export async function sendSmsStep(ctx: TenantContext, a: {
  e: Enr; c: Camp; step: Step; values: Values; phone: string; sender: typeof schema.senders.$inferSelect; quo: { apiKey: () => string; meta: QuoMeta };
  now: Date; onSent: () => void;
  advance: (e: Enr, c: Camp) => Promise<void>; end: (e: Enr, s: 'completed' | 'stopped' | 'failed', r: string) => Promise<void>; wait: (e: Enr, until: Date, r: string | null, attempt?: boolean) => Promise<void>;
}) {
  const { e, c, step, phone, sender, now } = a;
  const version = pickVersion(step.id, e.contactId, versionsOf(step));
  let text = fillFields(version.body, a.values).trim();
  // The first text Firstword sends to a number says how to opt out (carrier best practice).
  const before = await db().select({ id: M.id }).from(M).where(and(eq(M.tenantId, ctx.tenantId), eq(M.channel, 'sms'), eq(M.toAddress, phone), eq(M.status, 'sent'))).limit(1);
  if (!before.length && !/\bstop\b/i.test(text)) text = `${text}\n\n${OPT_OUT_LINE}`;

  const messageId = crypto.randomUUID();
  await db().insert(M).values({ id: messageId, tenantId: ctx.tenantId, enrollmentId: e.id, campaignId: c.id, stepId: step.id, senderId: sender.id,
    channel: 'sms', contactId: e.contactId, toAddress: phone, status: 'sent', sentAt: now, variant: version.key });
  try {
    const r = await sendText(a.quo.apiKey(), { content: text.slice(0, 1600), from: sender.quoNumberId!, to: phone, userId: quoUserFor(a.quo.meta.numbers, sender.quoNumberId!, sender.email) });
    await db().update(M).set({ providerMessageId: r.id }).where(eq(M.id, messageId));
    await recordEvent(ctx.tenantId, { type: 'sent', campaignId: c.id, enrollmentId: e.id, messageId, contactId: e.contactId,
      detail: `${versionsOf(step).length > 1 ? `Version ${version.key}: ` : ''}Text → ${phone}` });
    a.onSent();
    await a.advance(e, c);
  } catch (err) {
    const msg = (err as Error).message.slice(0, 300);
    await db().update(M).set({ status: 'failed', error: msg }).where(eq(M.id, messageId));
    const later = (ms: number) => new Date(now.getTime() + ms);
    if (err instanceof QuoApiError) {
      if (err.status === 401) { await markQuoBroken(ctx.tenantId, 'Quo stopped accepting the API key'); await a.wait(e, later(3_600_000), 'Quo needs reconnecting: the API key was revoked or replaced', true); return; }
      if (err.code === QUO_ERRORS.a2pNotApproved) { await a.wait(e, later(6 * 3_600_000), 'Waiting for Quo’s US carrier registration (A2P 10DLC) to be approved for this number'); return; }
      if (err.code === QUO_ERRORS.dailyCap) { const tomorrow = new Date(zonedMidnight(ctx.settings.defaultTimezone, now).getTime() + 86_400_000 + ctx.settings.sendStartMins * 60_000); await a.wait(e, tomorrow, 'Quo’s daily texting limit for this number was reached'); return; }
      if (err.status === 402) { await a.wait(e, later(6 * 3_600_000), 'The Quo subscription has expired', true); return; }
      if (err.status >= 400 && err.status < 500 && err.status !== 429) { await a.end(e, 'failed', `Quo refused the text: ${msg}`); return; }
    }
    if (e.attempts + 1 >= 5) { await a.end(e, 'failed', `Gave up after 5 tries: ${msg}`); return; }
    await a.wait(e, later(15 * 60000 * (e.attempts + 1)), msg, true);
  }
}
