import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { createFieldDef, FieldError, listFieldDefs } from '@/lib/fields/store';

export const GET = withWorkspace(async ({ ctx }) => json({ fields: await listFieldDefs(ctx.tenantId) }));

export const POST = withWorkspace(async ({ role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only owners and admins can add fields.'] });
  const body = await readBody(req, z.object({ scope: z.enum(['sender', 'workspace']), label: z.string().trim().min(1, 'Name the field.').max(60) }));
  if (body instanceof Response) return body;
  try { return json({ field: await createFieldDef(ctx.tenantId, body.scope, body.label) }, 201); }
  catch (err) { if (err instanceof FieldError) return fail(400, 'invalid', { problems: [err.message] }); throw err; }
});
