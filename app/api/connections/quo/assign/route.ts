// PUT /api/connections/quo/assign — which Quo number a person's texts come from.
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { getQuo } from '@/lib/integrations/quo/connection';

export const PUT = withWorkspace(async ({ role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden');
  const body = await readBody(req, z.object({ senderId: z.string(), quoNumberId: z.string().nullable() }));
  if (body instanceof Response) return body;
  const q = await getQuo(ctx.tenantId);
  if (!q) return fail(409, 'not_connected');
  if (body.quoNumberId && !q.meta.numbers.some(n => n.id === body.quoNumberId)) return fail(400, 'invalid', { problems: ['That number isn’t in your Quo workspace. Refresh numbers and try again.'] });
  const r = await db().update(schema.senders).set({ quoNumberId: body.quoNumberId })
    .where(and(eq(schema.senders.tenantId, ctx.tenantId), eq(schema.senders.id, body.senderId))).returning({ id: schema.senders.id });
  return r.length ? json({ ok: true }) : fail(404, 'not_found');
});
