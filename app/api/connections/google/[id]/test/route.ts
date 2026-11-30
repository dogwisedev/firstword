// POST /api/connections/google/:id/test — sends a test email from this mailbox (Gmail or SMTP) to the person asking.
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { GmailNotConnectedError, GmailSendError } from '@/lib/integrations/google/connection';
import { getMailbox, mailboxLabel, sendFromMailbox } from '@/lib/integrations/mailbox';
import { SmtpError, markSmtpBroken } from '@/lib/integrations/smtp/connection';

export const POST = withWorkspace(async ({ user, role, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const c = await getMailbox(ctx.tenantId, (await params).id);
  if (!c) return fail(404, 'not_found');
  // The test only ever goes to the person asking, so owners and admins may test any mailbox.
  if (c.userId !== user.id && role === 'member') return fail(403, 'forbidden', { problems: ['Only the person who connected this mailbox, or an owner or admin, can send a test from it.'] });
  const via = mailboxLabel(c);
  try {
    await sendFromMailbox(c, {
      to: user.email, fromName: user.name, subject: 'Firstword test email',
      text: `This is a test from Firstword.\n\nIt was sent from ${c.externalAccountId} through ${via}, which means your sequences can send from this address.`,
      html: `<p>This is a test from Firstword.</p><p>It was sent from <strong>${c.externalAccountId}</strong> through ${via}, which means your sequences can send from this address.</p>`,
    });
    return json({ ok: true, to: user.email });
  } catch (err) {
    if (err instanceof GmailNotConnectedError) return fail(409, err.reason, { problems: ['Gmail needs reconnecting. Click Reconnect, then try again.'] });
    if (err instanceof GmailSendError) return fail(502, 'gmail_rejected', { problems: [`Gmail refused the email (${err.status}).`] });
    if (err instanceof SmtpError) { if (err.kind === 'auth') await markSmtpBroken(c, err.message); return fail(502, 'smtp_' + err.kind, { problems: [err.message] }); }
    throw err;
  }
});
