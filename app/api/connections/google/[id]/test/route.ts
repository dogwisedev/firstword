// POST /api/connections/google/:id/test — sends a test email from this mailbox to the person asking.
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { getGmailConnection, GmailNotConnectedError, GmailSendError, sendViaGmail } from '@/lib/integrations/google/connection';

export const POST = withWorkspace(async ({ user, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const id = (await params).id;
  const c = await getGmailConnection(ctx.tenantId, id);
  if (!c) return fail(404, 'not_found');
  if (c.userId !== user.id) return fail(403, 'forbidden', { problems: ['Only the person who connected this mailbox can send a test from it.'] });
  try {
    await sendViaGmail(ctx.tenantId, id, {
      to: user.email, fromName: user.name, subject: 'Firstword test email',
      text: `This is a test from Firstword.\n\nIt was sent from ${c.externalAccountId} through Gmail, which means your sequences can send from this address.`,
      html: `<p>This is a test from Firstword.</p><p>It was sent from <strong>${c.externalAccountId}</strong> through Gmail, which means your sequences can send from this address.</p>`,
    });
    return json({ ok: true, to: user.email });
  } catch (err) {
    if (err instanceof GmailNotConnectedError) return fail(409, err.reason, { problems: ['Gmail needs reconnecting. Click Reconnect, then try again.'] });
    if (err instanceof GmailSendError) return fail(502, 'gmail_rejected', { problems: [`Gmail refused the email (${err.status}).`] });
    throw err;
  }
});
