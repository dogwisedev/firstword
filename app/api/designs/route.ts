import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { json, originCheck, readBody } from '@/lib/core/api';
import { createDesign, listDesigns, MAX_HTML_BYTES } from '@/lib/designs/store';

export const GET = withWorkspace(async ({ ctx }) =>
  json({ designs: (await listDesigns(ctx.tenantId)).map(({ html: _h, ...d }) => d) }));

export const POST = withWorkspace(async ({ ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({
    name: z.string().trim().min(1, 'Name the design.').max(120),
    html: z.string().max(MAX_HTML_BYTES, 'That HTML is over 500 KB. Emails that large get cut off; trim it down.').optional(),
  }));
  if (body instanceof Response) return body;
  return json({ id: await createDesign(ctx.tenantId, { ...body, brand: ctx.settings.brandName ?? ctx.tenant.name }) }, 201);
});
