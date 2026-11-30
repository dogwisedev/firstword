// DELETE /api/connections/google/:id — any mailbox (Gmail or SMTP): its owner, or a workspace owner/admin.
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { disconnectMailbox, getMailbox } from '@/lib/integrations/mailbox';
import { audit } from '@/lib/core/audit';

export const DELETE = withWorkspace(async ({ user, role, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const id = (await params).id;
  const c = await getMailbox(ctx.tenantId, id);
  if (!c) return fail(404, 'not_found');
  if (c.userId !== user.id && role === 'member') return fail(403, 'forbidden');
  await disconnectMailbox(ctx.tenantId, id);
  await audit(ctx.tenantId, user.id, c.provider === 'smtp' ? 'smtp.disconnected' : 'gmail.disconnected', c.externalAccountId);
  return json({ ok: true });
});
