import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { ContactError, enrollContact } from '@/lib/contacts/store';

export const POST = withWorkspace(async ({ ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ campaignId: z.string() }));
  if (body instanceof Response) return body;
  try { return json({ enrollmentId: await enrollContact(ctx.tenantId, (await params).id, body.campaignId) }, 201); }
  catch (err) { if (err instanceof ContactError) return fail(400, 'invalid', { problems: [err.message] }); throw err; }
});
