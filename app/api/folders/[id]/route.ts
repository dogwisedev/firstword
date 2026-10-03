import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { deleteFolder, renameFolder } from '@/lib/sequences/store';

type P = { params: Promise<{ id: string }> };

export const PATCH = withWorkspace(async ({ ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ name: z.string().trim().min(1, 'Name the folder.').max(60) }));
  if (body instanceof Response) return body;
  return (await renameFolder(ctx.tenantId, (await params).id, body.name)) ? json({ ok: true }) : fail(404, 'not_found');
});

export const DELETE = withWorkspace(async ({ ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  return (await deleteFolder(ctx.tenantId, (await params).id)) ? json({ ok: true }) : fail(404, 'not_found');
});
