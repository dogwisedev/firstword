import { and, eq } from 'drizzle-orm';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { audit } from '@/lib/core/audit';

const E = schema.enrollments;

export const POST = withWorkspace(async ({ user, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const id = (await params).id;
  const r = await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: `Stopped by ${user.name || user.email}`, nextSendAt: null })
    .where(and(eq(E.tenantId, ctx.tenantId), eq(E.id, id), eq(E.status, 'active'))).returning({ id: E.id, contactId: E.contactId });
  if (!r.length) return fail(404, 'not_found');
  await audit(ctx.tenantId, user.id, 'enrollment.stopped', r[0]!.contactId);
  return json({ ok: true });
});
