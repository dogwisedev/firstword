// DELETE /api/connections/google/:id — the mailbox's owner, or a workspace owner/admin.
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { disconnectGmail, getGmailConnection } from '@/lib/integrations/google/connection';
import { audit } from '@/lib/core/audit';

export const DELETE = withWorkspace(async ({ user, role, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const id = (await params).id;
  const c = await getGmailConnection(ctx.tenantId, id);
  if (!c) return fail(404, 'not_found');
  if (c.userId !== user.id && role === 'member') return fail(403, 'forbidden');
  await disconnectGmail(ctx.tenantId, id);
  await audit(ctx.tenantId, user.id, 'gmail.disconnected', c.externalAccountId);
  return json({ ok: true });
});
