import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { contactInput, ContactError, deleteContact, updateContact } from '@/lib/contacts/store';

type P = { params: Promise<{ id: string }> };

export const PATCH = withWorkspace(async ({ ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, contactInput);
  if (body instanceof Response) return body;
  try { const c = await updateContact(ctx.tenantId, (await params).id, body); return c ? json({ contact: c }) : fail(404, 'not_found'); }
  catch (err) { if (err instanceof ContactError) return fail(400, 'invalid', { problems: [err.message] }); throw err; }
});

export const DELETE = withWorkspace(async ({ role, ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only owners and admins can delete contacts.'] });
  return (await deleteContact(ctx.tenantId, (await params).id)) ? json({ ok: true }) : fail(404, 'not_found');
});
