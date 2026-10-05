import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { contactInput, ContactError, createContact, listContacts } from '@/lib/contacts/store';
import { sourceOf } from '@/lib/contacts/source';

export const GET = withWorkspace(async ({ ctx }, req) => {
  const u = new URL(req.url);
  return json(await listContacts(ctx.tenantId, u.searchParams.get('q') ?? undefined, Number(u.searchParams.get('page') ?? 0) || 0));
});

export const POST = withWorkspace(async ({ user, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (sourceOf(ctx) !== 'firstword') return fail(409, 'wrong_mode', { problems: ['This workspace’s contacts live in HubSpot. Add them there.'] });
  const body = await readBody(req, contactInput);
  if (body instanceof Response) return body;
  try { return json({ contact: await createContact(ctx.tenantId, body, user.email) }, 201); }
  catch (err) { if (err instanceof ContactError) return fail(400, 'invalid', { problems: [err.message] }); throw err; }
});
