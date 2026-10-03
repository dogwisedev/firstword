// POST /api/connections/hubspot/disconnect — owners and admins only.
import { withWorkspace } from '@/lib/auth/session';
import { sameOrigin } from '@/lib/core/http';
import { disconnectHubSpot } from '@/lib/integrations/hubspot/connection';
import { audit } from '@/lib/core/audit';

export const POST = withWorkspace(async ({ user, role, ctx }, req) => {
  if (!sameOrigin(req)) return Response.json({ error: 'bad_origin' }, { status: 403 });
  if (role === 'member') return Response.json({ error: 'forbidden' }, { status: 403 });
  await disconnectHubSpot(ctx.tenantId);
  await audit(ctx.tenantId, user.id, 'hubspot.disconnected');
  return Response.json({ ok: true });
});
