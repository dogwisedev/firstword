import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { deleteFieldDef } from '@/lib/fields/store';

export const DELETE = withWorkspace(async ({ role, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden');
  return (await deleteFieldDef(ctx.tenantId, (await params).id)) ? json({ ok: true }) : fail(404, 'not_found');
});
