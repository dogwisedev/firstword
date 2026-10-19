// /api/connections/quo — connect (POST, paste an API key), status (GET), disconnect (DELETE).
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { audit } from '@/lib/core/audit';
import { connectQuo, disconnectQuo, getQuo, QuoConnectError } from '@/lib/integrations/quo/connection';
import { listTeam } from '@/lib/team/store';
import { ensureMemberSender, sourceOf } from '@/lib/contacts/source';

export const POST = withWorkspace(async ({ user, role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only owners and admins can connect Quo.'] });
  const body = await readBody(req, z.object({ apiKey: z.string().trim().min(10, 'Paste the whole API key.').max(400) }));
  if (body instanceof Response) return body;
  // Outside HubSpot mode every team member is a sender, so their Quo numbers can be matched.
  if (sourceOf(ctx) !== 'hubspot') for (const m of (await listTeam(ctx.tenantId)).members) await ensureMemberSender(ctx.tenantId, { id: m.userId, email: m.email, name: m.name });
  try {
    const r = await connectQuo(ctx.tenantId, body.apiKey, process.env.APP_URL ?? '');
    await audit(ctx.tenantId, user.id, 'quo.connected', undefined, r);
    return json({ ok: true, ...r });
  } catch (err) {
    if (err instanceof QuoConnectError) return fail(400, err.reason, { problems: [err.message] });
    throw err;
  }
});

export const GET = withWorkspace(async ({ ctx }) => {
  const q = await getQuo(ctx.tenantId);
  return json(q ? { connected: true, status: q.status, keyLast4: q.meta.keyLast4, webhook: Boolean(q.meta.webhookId), numbers: q.meta.numbers } : { connected: false });
});

export const DELETE = withWorkspace(async ({ user, role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden');
  await disconnectQuo(ctx.tenantId);
  await audit(ctx.tenantId, user.id, 'quo.disconnected');
  return json({ ok: true });
});
