// PATCH (change role) and DELETE (remove) a workspace member.
// Nobody changes or removes the owner here, and only the owner can make or demote admins.
import { headers } from 'next/headers';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { auth } from '@/lib/auth/auth';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { cleanUpRemovedMember, getMember } from '@/lib/team/store';
import { audit } from '@/lib/core/audit';

type P = { params: Promise<{ id: string }> };

export const PATCH = withWorkspace(async ({ user, role, ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role !== 'owner') return fail(403, 'forbidden', { problems: ['Only the owner can change roles.'] });
  const m = await getMember(ctx.tenantId, (await params).id);
  if (!m) return fail(404, 'not_found');
  if (m.role === 'owner') return fail(400, 'invalid', { problems: ['The owner’s role can’t be changed here.'] });
  const body = await readBody(req, z.object({ role: z.enum(['member', 'admin']) }));
  if (body instanceof Response) return body;
  await auth.api.updateMemberRole({ body: { memberId: m.id, role: body.role, organizationId: ctx.tenantId }, headers: await headers() });
  await audit(ctx.tenantId, user.id, 'team.role_changed', m.userId, { role: body.role });
  return json({ ok: true });
});

export const DELETE = withWorkspace(async ({ user, role, ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  const m = await getMember(ctx.tenantId, (await params).id);
  if (!m) return fail(404, 'not_found');
  if (m.role === 'owner') return fail(400, 'invalid', { problems: ['The owner can’t be removed.'] });
  const self = m.userId === user.id;
  // Members can leave; removing others needs an admin, and only the owner removes admins.
  if (!self && (role === 'member' || (m.role === 'admin' && role !== 'owner'))) return fail(403, 'forbidden', { problems: ['You can’t remove this person.'] });
  if (self) await auth.api.leaveOrganization({ body: { organizationId: ctx.tenantId }, headers: await headers() });
  else await auth.api.removeMember({ body: { memberIdOrEmail: m.id, organizationId: ctx.tenantId }, headers: await headers() });
  const boxes = await cleanUpRemovedMember(ctx.tenantId, m.userId);
  await audit(ctx.tenantId, user.id, self ? 'team.left' : 'team.removed', m.userId, { mailboxesDisconnected: boxes });
  return json({ ok: true });
});
