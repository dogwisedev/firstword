// lib/engine/send.ts — sends the steps that are due for one workspace.
//
// Order of checks for each contact: sending hours (in their timezone) -> text steps need
// Quo -> has an email -> not unsubscribed or opted out in HubSpot -> has a sender with a
// connected Gmail -> under the daily limits -> send. Anything that can resolve itself later
// (outside hours, limit reached, Gmail disconnected) waits; anything that can't stops.
import { and, asc, count, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import type { TenantContext } from '../core/context';
import { sign } from '../core/crypto';
import { ceilings, clamp, perRun, warmupCap } from '../core/limits';
import { zonedMidnight } from '../core/time';
import { readRecords, logEmail } from '../integrations/hubspot/records';
import { contactsForSending, defaultSenderId, sourceOf } from '../contacts/source';
import { GmailNotConnectedError, GmailSendError } from '../integrations/google/connection';
import { sendFromMailbox, MAILBOX_PROVIDERS } from '../integrations/mailbox';
import { SmtpError, markSmtpBroken } from '../integrations/smtp/connection';
import { fillFields, fieldsUsed, textToHtml, trackLinks, addBeforeBodyEnd, marketingFooter, openPixel, type Values } from './render';
import { hubspotTimezone, nextSendTime } from './schedule';
import { recordEvent } from './events';
import { pickVersion, versionsOf } from './variants';
import { sendSmsStep } from './sms';
import { getQuo } from '../integrations/quo/connection';
import { normalizePhone } from '../contacts/clean';

const BATCH = 200;
const RETRY_LATER_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const { enrollments: E, campaigns: CA, campaignSteps: ST, messages: M, senders: SE, connections: CO, designs: DE, suppressions: SU } = schema;

export type SendSummary = { due: number; sent: number; waiting: number; stopped: number; failed: number; errors: string[] };
type Enr = typeof E.$inferSelect; type Camp = typeof CA.$inferSelect; type Step = typeof ST.$inferSelect;

const appUrl = () => (process.env.APP_URL ?? '').replace(/\/+$/, '');
export const unsubscribeToken = (tenantId: string, enrollmentId: string, email: string) => sign(`u|${tenantId}|${enrollmentId}|${email}`);

export async function sendDue(ctx: TenantContext, now = new Date()): Promise<SendSummary> {
  const sum: SendSummary = { due: 0, sent: 0, waiting: 0, stopped: 0, failed: 0, errors: [] };
  const due = await db().select({ e: E, c: CA }).from(E).innerJoin(CA, eq(CA.id, E.campaignId))
    .where(and(eq(E.tenantId, ctx.tenantId), eq(E.status, 'active'), eq(CA.status, 'active'), lte(E.nextSendAt, now)))
    .orderBy(asc(E.nextSendAt)).limit(BATCH);
  sum.due = due.length;
  if (!due.length) return sum;

  // ── Load everything the batch needs in a few queries ──
  const campaignIds = [...new Set(due.map(d => d.c.id))];
  const steps = await db().select().from(ST).where(inArray(ST.campaignId, campaignIds)).orderBy(asc(ST.position));
  const stepsOf = (id: string) => steps.filter(s => s.campaignId === id);
  const designIds = [...new Set(steps.flatMap(s => versionsOf(s).map(v => v.designId)).filter((x): x is string => !!x))];
  const designs = new Map((designIds.length ? await db().select().from(DE).where(and(eq(DE.tenantId, ctx.tenantId), inArray(DE.id, designIds))) : []).map(d => [d.id, d]));
  const senders = await db().select().from(SE).where(and(eq(SE.tenantId, ctx.tenantId), eq(SE.active, true)));
  const mailboxes = new Map((await db().select().from(CO).where(and(eq(CO.tenantId, ctx.tenantId), inArray(CO.provider, [...MAILBOX_PROVIDERS])))).map(m => [m.id, m]));

  const templates = steps.flatMap(s => versionsOf(s).flatMap(v => [v.subject ?? '', v.body, v.designId ? designs.get(v.designId)?.html ?? '' : '']));
  const used = fieldsUsed(templates);
  const hubspotMode = sourceOf(ctx) !== 'firstword';
  const contacts = await contactsForSending(ctx, due.map(d => d.e.contactId), used.contact);
  const dealIds = due.map(d => d.e.dealId).filter((x): x is string => !!x);
  const deals = hubspotMode && dealIds.length ? await readRecords(ctx.tenantId, 'deals', dealIds, ['hubspot_owner_id', 'dealname', ...used.deal]) : new Map();
  const fallbackSender = hubspotMode ? null : await defaultSenderId(ctx.tenantId);
  const anyText = due.some(d => stepsOf(d.c.id)[d.e.currentStep - 1]?.channel === 'sms');
  const quoConn = anyText ? await getQuo(ctx.tenantId) : null;
  const phones = anyText ? [...contacts.values()].map(c => normalizePhone(c.props.mobilephone ?? c.props.phone ?? null)).filter((x): x is string => !!x) : [];
  const smsSuppressed = new Set((phones.length ? await db().select({ a: SU.address }).from(SU)
    .where(and(eq(SU.tenantId, ctx.tenantId), eq(SU.channel, 'sms'), inArray(SU.address, phones))) : []).map(r => r.a));
  const emails = [...contacts.values()].map(c => c.email?.toLowerCase()).filter((x): x is string => !!x);
  const suppressed = new Set((emails.length ? await db().select({ a: SU.address }).from(SU)
    .where(and(eq(SU.tenantId, ctx.tenantId), eq(SU.channel, 'email'), inArray(SU.address, emails))) : []).map(r => r.a));

  // ── Daily limits ──
  const midnight = zonedMidnight(ctx.settings.defaultTimezone, now);
  const sentToday = new Map((await db().select({ s: M.senderId, n: count() }).from(M)
    .where(and(eq(M.tenantId, ctx.tenantId), eq(M.channel, 'email'), eq(M.status, 'sent'), gte(M.sentAt, midnight))).groupBy(M.senderId)).map(r => [r.s, r.n]));
  const campaignToday = new Map((await db().select({ c: M.campaignId, n: count() }).from(M)
    .where(and(eq(M.tenantId, ctx.tenantId), eq(M.status, 'sent'), gte(M.sentAt, midnight), inArray(M.campaignId, campaignIds))).groupBy(M.campaignId)).map(r => [r.c, r.n]));
  const thisRun = new Map<string, number>();
  const textsToday = new Map((anyText ? await db().select({ s: M.senderId, n: count() }).from(M)
    .where(and(eq(M.tenantId, ctx.tenantId), eq(M.channel, 'sms'), eq(M.status, 'sent'), gte(M.sentAt, midnight))).groupBy(M.senderId) : []).map(r => [r.s, r.n]));
  const textsThisRun = new Map<string, number>();
  const windowMins = Math.max(60, ctx.settings.sendEndMins - ctx.settings.sendStartMins);

  const wait = async (e: Enr, until: Date, reason: string | null, attempt = false) => {
    await db().update(E).set({ nextSendAt: until, lastError: reason, ...(attempt ? { attempts: sql`${E.attempts} + 1` } : {}) }).where(eq(E.id, e.id));
    sum.waiting++;
  };
  const end = async (e: Enr, status: 'completed' | 'stopped' | 'failed', reason: string) => {
    await db().update(E).set({ status, endedAt: now, endReason: reason, nextSendAt: null, ...(status === 'failed' ? { lastError: reason } : {}) }).where(eq(E.id, e.id));
    await recordEvent(ctx.tenantId, { type: status, campaignId: e.campaignId, enrollmentId: e.id, contactId: e.contactId, detail: reason });
    if (status === 'stopped') sum.stopped++; if (status === 'failed') sum.failed++;
  };
  const advance = async (e: Enr, c: Camp) => {
    const next = stepsOf(c.id)[e.currentStep];   // currentStep is 1-based, so this is the following step
    if (!next) return end(e, 'completed', 'Finished every step');
    await db().update(E).set({ currentStep: e.currentStep + 1, nextSendAt: new Date(now.getTime() + next.delayMinutes * 60000), attempts: 0, lastError: null }).where(eq(E.id, e.id));
  };

  for (const { e, c } of due) {
    try {
      const step = stepsOf(c.id)[e.currentStep - 1];
      if (!step) { await end(e, 'completed', 'Finished every step'); continue; }
      const contact = contacts.get(e.contactId);
      if (!contact) { await end(e, 'stopped', hubspotMode ? 'Contact no longer exists in HubSpot' : 'Contact was deleted'); continue; }
      const deal = e.dealId ? deals.get(e.dealId) ?? null : null;

      const tz = contact.timezone ?? ctx.settings.defaultTimezone;
      const when = nextSendTime(now, tz, { start: c.sendStartMins ?? ctx.settings.sendStartMins, end: c.sendEndMins ?? ctx.settings.sendEndMins, days: c.sendDays ?? ctx.settings.sendDays });
      if (when > now) { await wait(e, when, null); continue; }

      // HubSpot mode: the deal or contact owner in HubSpot. Firstword mode: the contact's owner, or the workspace owner.
      const ownerId = c.senderRule === 'contact_owner' ? contact.ownerHubspotId : c.senderRule === 'deal_owner' ? (deal?.hubspot_owner_id ?? contact.ownerHubspotId) : null;
      const sender = c.senderRule === 'fixed' ? senders.find(s => s.id === c.fixedSenderId)
        : hubspotMode ? senders.find(s => s.hubspotOwnerId === ownerId)
        : senders.find(s => s.id === (contact.ownerSenderId ?? fallbackSender));
      if (!sender) { await wait(e, new Date(now.getTime() + RETRY_LATER_MS), !hubspotMode ? 'No sender: give the contact an owner' : ownerId ? `HubSpot owner ${ownerId} isn't a Firstword sender` : 'The contact has no owner in HubSpot', true); continue; }

      if (step.channel === 'sms') {
        if (!quoConn) { await wait(e, new Date(now.getTime() + RETRY_LATER_MS), 'Texts start sending once Quo is connected'); continue; }
        if (quoConn.status !== 'active') { await wait(e, new Date(now.getTime() + RETRY_LATER_MS), 'Quo needs reconnecting (Home, Text messages)', true); continue; }
        const phone = normalizePhone(contact.props.mobilephone ?? contact.props.phone ?? null);
        if (!phone) { await end(e, 'stopped', 'Contact has no mobile number'); continue; }
        if (smsSuppressed.has(phone)) { await end(e, 'stopped', 'Contact opted out of texts'); continue; }
        if (!sender.quoNumberId) { await wait(e, new Date(now.getTime() + RETRY_LATER_MS), `${sender.name ?? sender.email} has no Quo number yet (Home, Text messages)`, true); continue; }
        const cap = ctx.limits.textsPerNumberPerDay, ran = textsThisRun.get(sender.id) ?? 0;
        if ((textsToday.get(sender.id) ?? 0) + ran >= cap || ran >= perRun(cap, windowMins)) { sum.waiting++; continue; }
        if (c.maxSendsPerDay && (campaignToday.get(c.id) ?? 0) >= clamp(c.maxSendsPerDay, ceilings().enrollmentsPerCampaignPerDay)) { sum.waiting++; continue; }
        const sentAlready = await db().select({ id: M.id }).from(M).where(and(eq(M.enrollmentId, e.id), eq(M.stepId, step.id), gte(M.sentAt, e.enrolledAt), eq(M.status, 'sent'))).limit(1);
        if (sentAlready.length) { await advance(e, c); continue; }
        await sendSmsStep(ctx, { e, c, step, values: valuesFor(ctx, contact.props, deal, sender, sender.email), phone, sender, quo: quoConn, now,
          // Only texts Quo accepted count toward the limits.
          onSent: () => { sum.sent++; textsThisRun.set(sender.id, (textsThisRun.get(sender.id) ?? 0) + 1); campaignToday.set(c.id, (campaignToday.get(c.id) ?? 0) + 1); }, advance, end, wait });
        continue;
      }

      const email = contact.email?.trim().toLowerCase();
      if (!email) { await end(e, 'stopped', 'Contact has no email address'); continue; }
      if (contact.optedOut || suppressed.has(email)) { await end(e, 'stopped', 'Contact unsubscribed'); continue; }
      const box = sender.mailboxConnectionId ? mailboxes.get(sender.mailboxConnectionId) : undefined;
      if (!box || box.status !== 'active') { await wait(e, new Date(now.getTime() + RETRY_LATER_MS), `${sender.name ?? sender.email} needs to connect their email`, true); continue; }

      const connectedAt = new Date(String((box.meta as { connectedAt?: string }).connectedAt ?? box.createdAt));
      const dayCap = ctx.settings.warmupEnabled ? warmupCap(ctx.limits.emailsPerSenderPerDay, connectedAt, now) : ctx.limits.emailsPerSenderPerDay;
      const done = (sentToday.get(sender.id) ?? 0) + (thisRun.get(sender.id) ?? 0);
      if (done >= dayCap || (thisRun.get(sender.id) ?? 0) >= perRun(dayCap, windowMins)) { sum.waiting++; continue; }   // next run
      if (c.maxSendsPerDay && (campaignToday.get(c.id) ?? 0) >= clamp(c.maxSendsPerDay, ceilings().enrollmentsPerCampaignPerDay)) { sum.waiting++; continue; }

      // Already sent this step for this enrollment (e.g. a crash after sending)? Just move on.
      const already = await db().select({ id: M.id }).from(M).where(and(eq(M.enrollmentId, e.id), eq(M.stepId, step.id), gte(M.sentAt, e.enrolledAt), eq(M.status, 'sent'))).limit(1);
      if (already.length) { await advance(e, c); continue; }

      await sendStep(ctx, { e, c, step, contact: contact.props, deal, logToHubSpot: hubspotMode, sender, box, email, now, designs, sum, advance, end, wait });
      thisRun.set(sender.id, (thisRun.get(sender.id) ?? 0) + 1);
      campaignToday.set(c.id, (campaignToday.get(c.id) ?? 0) + 1);
    } catch (err) {
      sum.errors.push(`${e.contactId}: ${(err as Error).message.slice(0, 200)}`);
      await db().update(E).set({ attempts: sql`${E.attempts} + 1`, lastError: (err as Error).message.slice(0, 300), nextSendAt: new Date(now.getTime() + 15 * 60000) }).where(eq(E.id, e.id));
    }
  }
  return sum;
}

/** The values {{contact.*}}, {{deal.*}}, {{sender.*}} and {{workspace.*}} fill in from. */
function valuesFor(ctx: TenantContext, contact: Record<string, string | null>, deal: Record<string, string | null> | null, sender: typeof SE.$inferSelect, senderEmail: string): Values {
  return {
    contact, deal: deal ?? {},
    sender: { ...sender.fields, first_name: sender.name?.split(' ')[0] ?? '', name: sender.name ?? '', email: senderEmail, booking_link: sender.bookingLink || ctx.settings.bookingLinkFallback || '' },
    workspace: ctx.settings.fields ?? {},
  };
}

async function sendStep(ctx: TenantContext, a: {
  e: Enr; c: Camp; step: Step; contact: Record<string, string | null>; deal: Record<string, string | null> | null; logToHubSpot: boolean;
  sender: typeof SE.$inferSelect; box: typeof CO.$inferSelect; email: string; now: Date; designs: Map<string, typeof DE.$inferSelect>; sum: SendSummary;
  advance: (e: Enr, c: Camp) => Promise<void>; end: (e: Enr, s: 'completed' | 'stopped' | 'failed', r: string) => Promise<void>; wait: (e: Enr, until: Date, r: string | null, attempt?: boolean) => Promise<void>;
}) {
  const { e, c, step, contact, deal, sender, box, email, now, sum } = a;
  const app = appUrl();
  const values: Values = valuesFor(ctx, contact, deal, sender, box.externalAccountId);
  const messageId = crypto.randomUUID();
  const unsub = unsubscribeToken(ctx.tenantId, e.id, email);
  const version = pickVersion(step.id, e.contactId, versionsOf(step));
  const subject = fillFields(version.subject ?? '', values).trim() || '(no subject)';
  let html: string, text: string;
  if (step.format === 'design') {
    const d = version.designId ? a.designs.get(version.designId) : undefined;
    if (!d) { await a.end(e, 'failed', 'The design for this step was deleted'); return; }
    const footer = marketingFooter({ brand: ctx.settings.brandName ?? ctx.tenant.name, address: ctx.settings.postalAddress ?? '', unsubscribeUrl: `${app}/u/${unsub}` });
    html = addBeforeBodyEnd(fillFields(d.html, values, true), footer.html);
    text = fillFields(d.text, values) + footer.text;
  } else {
    text = fillFields(version.body, values);
    html = textToHtml(text);
  }
  html = trackLinks(html, url => `${app}/t/c/${sign(`c|${ctx.tenantId}|${messageId}|${url}`)}`, url => url.startsWith(`${app}/u/`));
  html = addBeforeBodyEnd(html, openPixel(`${app}/t/o/${sign(`o|${ctx.tenantId}|${messageId}`)}`));

  // Recorded before sending: if anything crashes after Gmail accepts it, the next run sees it and won't send twice.
  await db().insert(M).values({ id: messageId, tenantId: ctx.tenantId, enrollmentId: e.id, campaignId: c.id, stepId: step.id, senderId: sender.id,
    channel: 'email', contactId: e.contactId, toAddress: email, status: 'sent', sentAt: now, variant: version.key });
  try {
    const r = await sendFromMailbox(box, {
      to: email, fromName: sender.name, subject, text, html,
      unsubscribeUrl: `${app}/api/unsubscribe/${unsub}`, headers: { 'X-Firstword-Message': messageId },
    });
    await db().update(M).set({ providerMessageId: r.id }).where(eq(M.id, messageId));
    await recordEvent(ctx.tenantId, { type: 'sent', campaignId: c.id, enrollmentId: e.id, messageId, contactId: e.contactId,
      detail: `${versionsOf(step).length > 1 ? `Version ${version.key}: ` : ''}${subject} → ${email}` });
    sum.sent++;
    await a.advance(e, c);
    if (a.logToHubSpot) try {
      await logEmail(ctx.tenantId, { contactId: e.contactId, dealId: e.dealId, ownerId: sender.hubspotOwnerId, subject, html, text,
        from: { email: box.externalAccountId, name: sender.name }, to: email, sentAt: now });
    } catch (err) { console.warn('[engine] timeline log failed', (err as Error).message.slice(0, 200)); }
  } catch (err) {
    const msg = (err as Error).message.slice(0, 300);
    await db().update(M).set({ status: 'failed', error: msg }).where(eq(M.id, messageId));
    if (err instanceof GmailNotConnectedError) { await a.wait(e, new Date(now.getTime() + RETRY_LATER_MS), `${sender.name ?? sender.email} needs to reconnect Gmail`, true); return; }
    if (err instanceof SmtpError && err.kind === 'auth') { await markSmtpBroken(box, err.message); await a.wait(e, new Date(now.getTime() + RETRY_LATER_MS), `${sender.name ?? sender.email} needs to reconnect their email: the password stopped working`, true); return; }
    if (err instanceof SmtpError && err.kind === 'rejected') { await a.end(e, 'failed', err.message); return; }
    if (err instanceof GmailSendError && err.status >= 400 && err.status < 500 && err.status !== 429) { await a.end(e, 'failed', `Gmail refused the email (${err.status})`); return; }
    if (e.attempts + 1 >= MAX_ATTEMPTS) { await a.end(e, 'failed', `Gave up after ${MAX_ATTEMPTS} tries: ${msg}`); return; }
    await a.wait(e, new Date(now.getTime() + 15 * 60000 * (e.attempts + 1)), msg, true);
  }
}
