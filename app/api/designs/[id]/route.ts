import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { designIsLive } from '@/lib/designs/live';
import { deleteDesign, DesignConflictError, DesignInUseError, getDesign, MAX_HTML_BYTES, MAX_PROJECT_BYTES, saveDesign } from '@/lib/designs/store';

type P = { params: Promise<{ id: string }> };

export const GET = withWorkspace(async ({ ctx }, _req, { params }: P) => {
  const d = await getDesign(ctx.tenantId, (await params).id);
  return d ? json(d) : fail(404, 'not_found');
});

export const PUT = withWorkspace(async ({ role, ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({
    version: z.number().int().min(1),
    name: z.string().trim().min(1, 'Name the design.').max(120),
    html: z.string().max(MAX_HTML_BYTES, 'The design is over 500 KB. Remove large sections or embedded images.'),
    project: z.record(z.unknown()).nullable(),
  }));
  if (body instanceof Response) return body;
  if (!(await getDesign(ctx.tenantId, (await params).id))) return fail(404, 'not_found');
  if (role === 'member' && await designIsLive(ctx.tenantId, (await params).id))
    return fail(403, 'forbidden', { problems: ['This design is in a sequence that’s on, so only owners and admins can change it. Duplicate it to work on a copy.'] });
  if (body.project && JSON.stringify(body.project).length > MAX_PROJECT_BYTES) return fail(400, 'invalid', { problems: ['The design is too large to save. Remove embedded images and link to them instead.'] });
  try {
    const version = await saveDesign(ctx.tenantId, (await params).id, body);
    return json({ ok: true, version, design: await getDesign(ctx.tenantId, (await params).id) });
  } catch (err) {
    if (err instanceof DesignConflictError) return fail(409, 'version_conflict');
    throw err;
  }
});

export const DELETE = withWorkspace(async ({ ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  try {
    return (await deleteDesign(ctx.tenantId, (await params).id)) ? json({ ok: true }) : fail(404, 'not_found');
  } catch (err) {
    if (err instanceof DesignInUseError) return fail(409, 'in_use', { problems: [`Used in ${err.sequences.join(', ')}. Choose another design in those steps first.`] });
    throw err;
  }
});
