import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { duplicateDesign } from '@/lib/designs/store';

export const POST = withWorkspace(async ({ ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const id = await duplicateDesign(ctx.tenantId, (await params).id);
  return id ? json({ id }, 201) : fail(404, 'not_found');
});
