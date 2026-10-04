// PUT /api/senders/:id — a sender's booking link and custom fields. Senders edit their
// own (matched by email); owners and admins can edit anyone's.
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { cleanValues, knownFieldsFor } from '@/lib/fields/store';
import { MAX_FIELD_VALUE } from '@/lib/fields/rules';

const SE = schema.senders;

export const PUT = withWorkspace(async ({ user, role, ctx }, req, { params }: { params: Promise<{ id: string }> }) => {
  const bad = originCheck(req); if (bad) return bad;
  const s = (await db().select().from(SE).where(and(eq(SE.tenantId, ctx.tenantId), eq(SE.id, (await params).id))).limit(1))[0];
  if (!s) return fail(404, 'not_found');
  if (role === 'member' && s.email.toLowerCase() !== user.email.toLowerCase()) return fail(403, 'forbidden', { problems: ['You can only edit your own profile.'] });
  const body = await readBody(req, z.object({
    bookingLink: z.string().trim().max(MAX_FIELD_VALUE).nullable(),
    fields: z.record(z.string().max(MAX_FIELD_VALUE, 'Keep each field under 500 characters.')),
  }));
  if (body instanceof Response) return body;
  const known = await knownFieldsFor(ctx.tenantId);
  await db().update(SE).set({ bookingLink: body.bookingLink || null, fields: cleanValues(body.fields, known.sender) }).where(eq(SE.id, s.id));
  return json({ ok: true });
});
