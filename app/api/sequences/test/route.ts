// POST /api/sequences/test — send one email step to yourself, exactly as a contact would get it
// (fields filled, design and footer applied), from your own connected mailbox. Uses what's in
// the editor right now, saved or not. Nothing is tracked or recorded as a real send.
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { addBeforeBodyEnd, fillFields, marketingFooter, textToHtml, type Values } from '@/lib/engine/render';
import { GmailNotConnectedError, GmailSendError } from '@/lib/integrations/google/connection';
import { MAILBOX_PROVIDERS, sendFromMailbox } from '@/lib/integrations/mailbox';
import { SmtpError } from '@/lib/integrations/smtp/connection';

export const maxDuration = 30;
const { connections: C, senders: S, contacts: CT, designs: D } = schema;

export const POST = withWorkspace(async ({ user, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({
    format: z.enum(['text', 'design']).default('text'),
    subject: z.string().max(300).default(''), body: z.string().max(50_000).default(''), designId: z.string().nullish(),
  }));
  if (body instanceof Response) return body;

  const box = (await db().select().from(C).where(and(eq(C.tenantId, ctx.tenantId), eq(C.userId, user.id), eq(C.status, 'active'), inArray(C.provider, [...MAILBOX_PROVIDERS]))).limit(1))[0];
  if (!box) return fail(409, 'no_mailbox', { problems: ['Connect your own email first (Team page), then send the test.'] });

  // Fields fill from a real contact when the workspace has one, otherwise from a sample.
  const c = (await db().select().from(CT).where(eq(CT.tenantId, ctx.tenantId)).orderBy(desc(CT.createdAt)).limit(1))[0];
  const contact: Record<string, string | null> = c
    ? { ...c.fields, firstname: c.firstName, lastname: c.lastName, email: c.email, phone: c.phone }
    : { firstname: 'Alex', lastname: 'Sample', email: user.email, company: 'Sample Co' };
  const me = (await db().select().from(S).where(and(eq(S.tenantId, ctx.tenantId), eq(S.mailboxConnectionId, box.id))).limit(1))[0];
  const values: Values = { contact, deal: {},
    sender: { ...(me?.fields ?? {}), first_name: (me?.name ?? user.name ?? '').split(' ')[0] ?? '', name: me?.name ?? user.name ?? '', email: box.externalAccountId, booking_link: me?.bookingLink || ctx.settings.bookingLinkFallback || '' },
    workspace: ctx.settings.fields ?? {} };

  const subject = `[Test] ${fillFields(body.subject, values).trim() || '(no subject)'}`;
  let html: string, text: string;
  if (body.format === 'design') {
    const d = body.designId ? (await db().select().from(D).where(and(eq(D.tenantId, ctx.tenantId), eq(D.id, body.designId))).limit(1))[0] : undefined;
    if (!d) return fail(400, 'no_design', { problems: ['Choose a design for this step first.'] });
    const footer = marketingFooter({ brand: ctx.settings.brandName ?? ctx.tenant.name, address: ctx.settings.postalAddress ?? '', unsubscribeUrl: `${(process.env.APP_URL ?? '').replace(/\/+$/, '')}/app` });
    html = addBeforeBodyEnd(fillFields(d.html, values, true), footer.html);
    text = fillFields(d.text, values) + footer.text;
  } else {
    if (!body.body.trim()) return fail(400, 'empty', { problems: ['Write the message first.'] });
    text = fillFields(body.body, values); html = textToHtml(text);
  }
  try {
    await sendFromMailbox(box, { to: user.email, fromName: me?.name ?? user.name, subject, text, html });
    return json({ ok: true, to: user.email, from: box.externalAccountId, sample: c ? [c.firstName, c.lastName].filter(Boolean).join(' ') || c.email || 'a contact' : 'a sample contact' });
  } catch (err) {
    if (err instanceof GmailNotConnectedError) return fail(409, 'reconnect', { problems: ['Gmail needs reconnecting (Team page), then try again.'] });
    if (err instanceof GmailSendError) return fail(502, 'gmail_rejected', { problems: [`Gmail refused the email (${err.status}).`] });
    if (err instanceof SmtpError) return fail(502, 'smtp_' + err.kind, { problems: [err.message] });
    throw err;
  }
});
