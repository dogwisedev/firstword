import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { createSequence, folderBelongs, listSequences } from '@/lib/sequences/store';
import { audit } from '@/lib/core/audit';

export const GET = withWorkspace(async ({ ctx }) => json(await listSequences(ctx.tenantId)));

export const POST = withWorkspace(async ({ user, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ name: z.string().trim().min(1).max(120), folderId: z.string().nullable().optional() }));
  if (body instanceof Response) return body;
  if (!(await folderBelongs(ctx.tenantId, body.folderId ?? null))) return fail(400, 'invalid', { problems: ['That folder no longer exists.'] });
  const id = await createSequence(ctx.tenantId, body);
  await audit(ctx.tenantId, user.id, 'sequence.created', id);
  return json({ id }, 201);
});
