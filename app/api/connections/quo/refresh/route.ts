import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { refreshNumbers } from '@/lib/integrations/quo/connection';

export const POST = withWorkspace(async ({ role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden');
  try { const n = await refreshNumbers(ctx.tenantId); return n ? json({ ok: true, numbers: n.length }) : fail(409, 'not_connected'); }
  catch { return fail(502, 'quo_unavailable', { problems: ['Quo didn’t respond, or the key no longer works. Try again, or replace the key.'] }); }
});
