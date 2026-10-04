// GET /api/sequences/:id/results — per step, per A/B version, over the last 90 days.
import { withWorkspace } from '@/lib/auth/session';
import { json } from '@/lib/core/api';
import { byStep } from '@/lib/reports/queries';

export const GET = withWorkspace(async ({ ctx }, _req, { params }: { params: Promise<{ id: string }> }) => {
  const steps = await byStep(ctx.tenantId, (await params).id, ctx.settings.defaultTimezone, 90);
  return json({ steps: Object.fromEntries(steps.map(s => [s.id, s.variants])) });
});
