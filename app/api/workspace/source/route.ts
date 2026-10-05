// PUT /api/workspace/source — choose where this workspace's customer data comes from.
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { audit } from '@/lib/core/audit';
import { sourceOf } from '@/lib/contacts/source';

export const PUT = withWorkspace(async ({ user, role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only owners and admins can change where customer data comes from.'] });
  const body = await readBody(req, z.object({ source: z.enum(['hubspot', 'firstword']) }));
  if (body instanceof Response) return body;
  const current = sourceOf(ctx);
  if (current && current !== body.source) {
    // Switching would strand people mid-sequence, so it needs every sequence off first.
    const on = await db().select({ id: schema.campaigns.id }).from(schema.campaigns)
      .where(and(eq(schema.campaigns.tenantId, ctx.tenantId), eq(schema.campaigns.status, 'active'))).limit(1);
    if (on.length) return fail(409, 'sequences_on', { problems: ['Pause every sequence before switching where customer data comes from.'] });
  }
  await db().update(schema.tenants).set({ contactSource: body.source }).where(eq(schema.tenants.id, ctx.tenantId));
  await audit(ctx.tenantId, user.id, 'workspace.contact_source', body.source, { previous: current });
  return json({ ok: true });
});
