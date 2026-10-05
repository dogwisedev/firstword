// DELETE /api/team/invitations/:id — cancel a pending invitation.
import { headers } from 'next/headers';
import { withWorkspace } from '@/lib/auth/session';
import { auth } from '@/lib/auth/auth';
import { fail, json, originCheck } from '@/lib/core/api';
import { audit } from '@/lib/core/audit';

export const DELETE = withWorkspace(async ({ user, role, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden');
  const id = (await params).id;
  try { await auth.api.cancelInvitation({ body: { invitationId: id }, headers: await headers() }); }
  catch { return fail(404, 'not_found'); }
  await audit(ctx.tenantId, user.id, 'team.invite_cancelled', id);
  return json({ ok: true });
});
