// POST /api/team/invite — owners and admins invite someone as a member or admin.
import { headers } from 'next/headers';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { auth } from '@/lib/auth/auth';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db } from '@/lib/core/db';
import { member, user } from '@/db/auth-schema';
import { audit } from '@/lib/core/audit';

export const POST = withWorkspace(async ({ user: me, role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only owners and admins can invite people.'] });
  const body = await readBody(req, z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address.'), role: z.enum(['member', 'admin']) }));
  if (body instanceof Response) return body;
  if (body.role === 'admin' && role !== 'owner') return fail(403, 'forbidden', { problems: ['Only the owner can invite admins.'] });
  const already = await db().select({ id: member.id }).from(member).innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, ctx.tenantId), eq(user.email, body.email))).limit(1);
  if (already.length) return fail(409, 'already_member', { problems: [`${body.email} is already in this workspace.`] });
  try {
    const inv = await auth.api.createInvitation({ body: { email: body.email, role: body.role, organizationId: ctx.tenantId, resend: true }, headers: await headers() });
    await audit(ctx.tenantId, me.id, 'team.invited', body.email, { role: body.role });
    return json({ ok: true, id: inv?.id }, 201);
  } catch (err) {
    console.error('[team] invite failed', (err as Error).message);
    return fail(400, 'invalid', { problems: ['Couldn’t send the invitation. Try again.'] });
  }
});
