import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { json, originCheck, readBody } from '@/lib/core/api';
import { createFolder } from '@/lib/sequences/store';

export const POST = withWorkspace(async ({ ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ name: z.string().trim().min(1, 'Name the folder.').max(60) }));
  if (body instanceof Response) return body;
  return json({ id: await createFolder(ctx.tenantId, body.name) }, 201);
});
